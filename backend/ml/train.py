from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    f1_score,
    log_loss,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

PROJECT_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(PROJECT_ROOT))

from backend.ml.features import (
    add_engineered_features,
    human_feature_label,
)

DATA_PATH = PROJECT_ROOT / "data" / "WA_Fn-UseC_-Telco-Customer-Churn.csv"
ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACTS_DIR / "model.joblib"
METRICS_PATH = ARTIFACTS_DIR / "metrics.json"
SCORED_CUSTOMERS_PATH = ARTIFACTS_DIR / "scored_customers.json"
FRONTEND_PUBLIC_DATA = PROJECT_ROOT / "frontend" / "public" / "data"

RANDOM_STATE = 42
N_SPLITS = 5
TOP_RISK_COUNT = 250
REPRESENTATIVE_COUNT = 50
PROFIT_PER_TRUE_POSITIVE = 500.0
INTERVENTION_COST = 50.0
THRESHOLDS_PROFIT = np.arange(0.30, 0.701, 0.05)
THRESHOLDS_FULL = np.arange(0.10, 0.901, 0.05)

SCORE_COLUMNS = [
    "customerID",
    "tenure",
    "MonthlyCharges",
    "TotalCharges",
    "Contract",
    "InternetService",
    "TechSupport",
    "PaymentMethod",
    "SeniorCitizen",
    "OnlineSecurity",
    "OnlineBackup",
    "DeviceProtection",
    "StreamingTV",
    "StreamingMovies",
]


def load_and_clean_data(path: Path) -> pd.DataFrame:
    """Load Telco churn data, filling blank TotalCharges with 0.0 to retain tenure==0 rows."""
    df = pd.read_csv(path)
    required_columns = {"customerID", "TotalCharges", "Churn"}
    missing_columns = required_columns.difference(df.columns)
    if missing_columns:
        raise ValueError(f"Dataset is missing required columns: {sorted(missing_columns)}")

    df["TotalCharges"] = pd.to_numeric(df["TotalCharges"], errors="coerce").fillna(0.0)
    df = df.dropna(subset=["Churn"]).copy()

    churn_map = {"Yes": 1, "No": 0}
    unknown_churn = set(df["Churn"].dropna().unique()).difference(churn_map)
    if unknown_churn:
        raise ValueError(f"Unexpected Churn values: {sorted(unknown_churn)}")
    df["Churn"] = df["Churn"].map(churn_map).astype(int)

    if df["Churn"].nunique() != 2:
        raise ValueError("The target must contain both Churn classes")
    return df.reset_index(drop=True)


def make_preprocessor(X: pd.DataFrame) -> ColumnTransformer:
    numeric_columns = X.select_dtypes(include=["number"]).columns.tolist()
    categorical_columns = X.select_dtypes(exclude=["number"]).columns.tolist()
    return ColumnTransformer(
        transformers=[
            ("numeric", StandardScaler(), numeric_columns),
            (
                "categorical",
                OneHotEncoder(handle_unknown="ignore", sparse_output=False),
                categorical_columns,
            ),
        ]
    )


def top_decile_lift(y_true: np.ndarray, y_prob: np.ndarray) -> float:
    n = max(1, int(np.ceil(len(y_true) * 0.10)))
    order = np.argsort(y_prob)[::-1][:n]
    base_rate = float(np.mean(y_true))
    if base_rate <= 0:
        return 1.0
    return float(np.mean(y_true[order]) / base_rate)


def fold_metrics(y_true: np.ndarray, y_prob: np.ndarray) -> dict[str, float]:
    y_pred = (y_prob >= 0.50).astype(int)
    eps = 1e-12
    p = np.clip(y_prob, eps, 1.0 - eps)
    return {
        "roc_auc": float(roc_auc_score(y_true, p)),
        "pr_auc": float(average_precision_score(y_true, p)),
        "f1": float(f1_score(y_true, y_pred, zero_division=0)),
        "precision": float(precision_score(y_true, y_pred, zero_division=0)),
        "recall": float(recall_score(y_true, y_pred, zero_division=0)),
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "brier_score": float(brier_score_loss(y_true, p)),
        "log_loss": float(log_loss(y_true, p)),
        "top_decile_lift": top_decile_lift(y_true, p),
    }


def summarize_cv(fold_results: list[dict[str, float]]) -> dict[str, dict[str, float]]:
    keys = fold_results[0].keys()
    return {
        key: {
            "mean": round(float(np.mean([f[key] for f in fold_results])), 6),
            "std": round(float(np.std([f[key] for f in fold_results])), 6),
        }
        for key in keys
    }


def logit_from_prob(prob: np.ndarray) -> np.ndarray:
    p = np.clip(prob, 1e-6, 1.0 - 1e-6)
    return np.log(p / (1.0 - p))


def fit_platt_oof(
    logits_oof: np.ndarray, y: np.ndarray
) -> tuple[float, float, np.ndarray]:
    """Fit Platt scaling strictly via nested OOF folds to avoid evaluation leakage."""
    skf = StratifiedKFold(n_splits=N_SPLITS, shuffle=True, random_state=RANDOM_STATE)
    calibrated_oof = np.zeros_like(logits_oof, dtype=float)
    for tr_idx, va_idx in skf.split(logits_oof.reshape(-1, 1), y):
        cal = LogisticRegression(C=1.0, max_iter=1000)
        cal.fit(logits_oof[tr_idx].reshape(-1, 1), y[tr_idx])
        calibrated_oof[va_idx] = cal.predict_proba(
            logits_oof[va_idx].reshape(-1, 1)
        )[:, 1]
    full_cal = LogisticRegression(C=1.0, max_iter=1000)
    full_cal.fit(logits_oof.reshape(-1, 1), y)
    return (
        float(full_cal.coef_[0][0]),
        float(full_cal.intercept_[0]),
        calibrated_oof,
    )


def compute_reliability_curve(
    y_true: np.ndarray, y_prob: np.ndarray, bins: int = 8
) -> list[dict[str, Any]]:
    edges = np.linspace(0.0, 1.0, bins + 1)
    result: list[dict[str, Any]] = []
    for i in range(bins):
        lo, hi = edges[i], edges[i + 1]
        if i == bins - 1:
            mask = (y_prob >= lo) & (y_prob <= hi)
        else:
            mask = (y_prob >= lo) & (y_prob < hi)
        count = int(np.sum(mask))
        if count == 0:
            continue
        result.append(
            {
                "bin_label": f"{int(round(lo * 100))}–{int(round(hi * 100))}%",
                "mean_predicted": round(float(np.mean(y_prob[mask])), 4),
                "actual_rate": round(float(np.mean(y_true[mask])), 4),
                "count": count,
            }
        )
    return result


def compute_gains_curve(
    y_true: np.ndarray, y_prob: np.ndarray
) -> list[dict[str, float | int]]:
    order = np.argsort(y_prob)[::-1]
    sorted_y = y_true[order]
    total_positives = max(1, int(np.sum(sorted_y)))
    total_n = len(sorted_y)
    rows: list[dict[str, float | int]] = []
    for pct in range(10, 101, 10):
        cutoff = max(1, int(np.ceil(total_n * (pct / 100.0))))
        captured = int(np.sum(sorted_y[:cutoff]))
        captured_pct = (captured / total_positives) * 100.0
        rows.append(
            {
                "population_pct": pct,
                "churners_captured_pct": round(float(captured_pct), 2),
                "lift": round(float(captured_pct / pct), 3),
                "random_pct": pct,
            }
        )
    return rows


def compute_threshold_curve(
    y_true: np.ndarray, y_prob: np.ndarray
) -> list[dict[str, float | int]]:
    rows: list[dict[str, float | int]] = []
    n = len(y_true)
    for t in THRESHOLDS_FULL:
        pred = (y_prob >= t).astype(int)
        tp = int(np.sum((y_true == 1) & (pred == 1)))
        fp = int(np.sum((y_true == 0) & (pred == 1)))
        tn = int(np.sum((y_true == 0) & (pred == 0)))
        fn = int(np.sum((y_true == 1) & (pred == 0)))
        prec = tp / max(1, tp + fp)
        rec = tp / max(1, tp + fn)
        f1 = (2 * prec * rec) / max(1e-12, prec + rec)
        flagged = tp + fp
        rows.append(
            {
                "threshold": round(float(t), 2),
                "tp": tp,
                "fp": fp,
                "tn": tn,
                "fn": fn,
                "precision": round(float(prec), 4),
                "recall": round(float(rec), 4),
                "f1": round(float(f1), 4),
                "flagged_count": flagged,
                "flagged_pct": round(float((flagged / max(1, n)) * 100.0), 2),
            }
        )
    return rows


def compute_profit_curve(
    y_true: np.ndarray, y_prob: np.ndarray
) -> list[dict[str, float | int]]:
    curve: list[dict[str, float | int]] = []
    for t in THRESHOLDS_PROFIT:
        y_pred = (y_prob >= t).astype(int)
        tp = int(np.sum((y_true == 1) & (y_pred == 1)))
        fp = int(np.sum((y_true == 0) & (y_pred == 1)))
        profit = (
            tp * PROFIT_PER_TRUE_POSITIVE
            - (tp + fp) * INTERVENTION_COST
        )
        curve.append(
            {
                "threshold": round(float(t), 2),
                "predicted_positive": int(np.sum(y_pred)),
                "true_positive": tp,
                "false_positive": fp,
                "profit": round(float(profit), 2),
            }
        )
    return curve


def compute_subgroup_audit(
    df_eng: pd.DataFrame, y_true: np.ndarray, y_prob: np.ndarray
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for dim in ["Contract", "tenure_bucket", "is_auto_pay"]:
        values = df_eng[dim].astype(str).to_numpy()
        for group in sorted(np.unique(values)):
            mask = values == group
            count = int(np.sum(mask))
            if count == 0:
                continue
            actual = float(np.mean(y_true[mask]))
            predicted = float(np.mean(y_prob[mask]))
            brier = float(brier_score_loss(y_true[mask], y_prob[mask]))
            mrr_at_risk = float(
                np.sum(
                    pd.to_numeric(df_eng.loc[mask, "MonthlyCharges"], errors="coerce")
                    .fillna(0.0)
                    .to_numpy()[y_prob[mask] >= 0.50]
                )
            )
            label = (
                "Auto-pay"
                if dim == "is_auto_pay" and group in {"1", "1.0"}
                else "Manual pay"
                if dim == "is_auto_pay"
                else group
            )
            rows.append(
                {
                    "dimension": dim,
                    "group": label,
                    "count": count,
                    "actual_churn_rate": round(actual, 4),
                    "mean_predicted": round(predicted, 4),
                    "calibration_gap": round(predicted - actual, 4),
                    "brier_score": round(brier, 4),
                    "mrr_at_risk": round(mrr_at_risk, 2),
                }
            )
    return rows


def compute_score_distribution(y_prob: np.ndarray, bins: int = 10) -> list[float]:
    hist, _ = np.histogram(np.clip(y_prob, 0.0, 1.0), bins=bins, range=(0.0, 1.0))
    total = max(1, int(np.sum(hist)))
    return [round(float(c / total), 6) for c in hist]


def extract_feature_drivers(
    pipeline: Pipeline, top_n: int = 12
) -> list[dict[str, Any]]:
    classifier = pipeline.named_steps["classifier"]
    feature_names = pipeline.named_steps["preprocessor"].get_feature_names_out()
    coefs = classifier.coef_[0]
    order = np.argsort(np.abs(coefs))[::-1][:top_n]
    return [
        {
            "feature": str(feature_names[i]).removeprefix("numeric__").removeprefix("categorical__"),
            "label": human_feature_label(str(feature_names[i])),
            "coefficient": round(float(coefs[i]), 6),
            "importance": round(float(abs(coefs[i])), 6),
            "direction": "risk_up" if float(coefs[i]) >= 0 else "protective",
        }
        for i in order
    ]


def build_risk_reasons(
    row: pd.Series, monthly_charge_threshold: float
) -> list[str]:
    reasons: list[str] = []
    if row["Contract"] == "Month-to-month" and float(row["tenure"]) <= 12:
        reasons.append("New month-to-month account (<= 12 mo)")
    elif row["Contract"] == "Month-to-month":
        reasons.append("Month-to-month contract")
    if float(row.get("is_auto_pay", 0)) == 0:
        reasons.append("Manual payment method")
    if float(row.get("avg_charge_ratio", 1.0)) > 1.08:
        reasons.append("Monthly bill above historical average")
    if row["TechSupport"] == "No":
        reasons.append("No tech support")
    if float(row["MonthlyCharges"]) >= monthly_charge_threshold:
        reasons.append("High monthly bill")
    if row["InternetService"] == "Fiber optic":
        reasons.append("Fiber optic internet")
    if len(reasons) < 2:
        reasons.append("Elevated predicted churn risk")
    return reasons[:3]


def export_scored_customers(
    df_eng: pd.DataFrame,
    y_probability: np.ndarray,
    monthly_charge_threshold: float,
) -> dict[str, int]:
    available_cols = [c for c in SCORE_COLUMNS if c in df_eng.columns]
    scored = df_eng[available_cols + ["avg_charge_ratio", "is_auto_pay"]].copy()
    scored["churn_probability"] = y_probability
    scored = scored.sort_values(
        ["churn_probability", "customerID"], ascending=[False, True]
    )

    top_risk = scored.head(TOP_RISK_COUNT)
    remaining = scored.iloc[len(top_risk) :]
    if len(remaining) >= REPRESENTATIVE_COUNT:
        rep_idx = np.linspace(0, len(remaining) - 1, REPRESENTATIVE_COUNT, dtype=int)
        representative = remaining.iloc[rep_idx]
    else:
        representative = remaining

    selected = pd.concat([top_risk, representative]).drop_duplicates(
        subset=["customerID"]
    )
    # Ensure at least one tenure == 0 row is present for parity verification
    zero_tenure = scored[scored["tenure"] == 0].head(1)
    if len(zero_tenure) > 0:
        selected = pd.concat([selected, zero_tenure]).drop_duplicates(
            subset=["customerID"]
        )

    selected["top_risk_reasons"] = selected.apply(
        lambda row: build_risk_reasons(row, monthly_charge_threshold), axis=1
    )

    export_cols = available_cols + ["churn_probability", "top_risk_reasons"]
    records = selected[export_cols].to_dict(orient="records")
    for record in records:
        record["churn_probability"] = round(float(record["churn_probability"]), 6)
        record["tenure"] = int(record["tenure"])
        record["MonthlyCharges"] = round(float(record["MonthlyCharges"]), 2)
        if "TotalCharges" in record:
            record["TotalCharges"] = round(float(record["TotalCharges"]), 2)
        if "SeniorCitizen" in record:
            record["SeniorCitizen"] = int(record["SeniorCitizen"])

    with SCORED_CUSTOMERS_PATH.open("w", encoding="utf-8") as file:
        json.dump(records, file, indent=2, allow_nan=False)

    return {
        "top_risk": len(top_risk),
        "representative": len(representative),
        "exported": len(records),
    }


def write_json(path: Path, payload: dict[str, Any]) -> None:
    with path.open("w", encoding="utf-8") as file:
        json.dump(payload, file, indent=2, allow_nan=False)


def main() -> None:
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"Telco dataset not found at {DATA_PATH}")

    df_raw = load_and_clean_data(DATA_PATH)
    df_eng = add_engineered_features(df_raw)
    y = df_raw["Churn"].to_numpy()

    X_base = df_raw.drop(columns=["Churn", "customerID"])
    X_eng = df_eng.drop(columns=["Churn", "customerID"])

    skf = StratifiedKFold(n_splits=N_SPLITS, shuffle=True, random_state=RANDOM_STATE)

    # 1. Baseline Logistic Regression (raw features, uncalibrated)
    base_folds: list[dict[str, float]] = []
    base_oof = np.zeros(len(y), dtype=float)
    for tr_idx, va_idx in skf.split(X_base, y):
        pipe = Pipeline(
            steps=[
                ("preprocessor", make_preprocessor(X_base)),
                ("classifier", LogisticRegression(max_iter=1000, random_state=RANDOM_STATE)),
            ]
        )
        pipe.fit(X_base.iloc[tr_idx], y[tr_idx])
        probs = pipe.predict_proba(X_base.iloc[va_idx])[:, 1]
        base_oof[va_idx] = probs
        base_folds.append(fold_metrics(y[va_idx], probs))

    # 2. Upgraded Logistic Regression (engineered features + tuned C)
    best_c = 1.0
    best_c_auc = -1.0
    for candidate_c in [0.1, 0.3, 1.0, 3.0]:
        aucs: list[float] = []
        for tr_idx, va_idx in skf.split(X_eng, y):
            pipe = Pipeline(
                steps=[
                    ("preprocessor", make_preprocessor(X_eng)),
                    (
                        "classifier",
                        LogisticRegression(
                            C=candidate_c,
                            max_iter=1500,
                            random_state=RANDOM_STATE,
                        ),
                    ),
                ]
            )
            pipe.fit(X_eng.iloc[tr_idx], y[tr_idx])
            probs = pipe.predict_proba(X_eng.iloc[va_idx])[:, 1]
            aucs.append(float(roc_auc_score(y[va_idx], probs)))
        mean_auc = float(np.mean(aucs))
        if mean_auc > best_c_auc:
            best_c_auc = mean_auc
            best_c = candidate_c

    up_folds: list[dict[str, float]] = []
    up_oof = np.zeros(len(y), dtype=float)
    for tr_idx, va_idx in skf.split(X_eng, y):
        pipe = Pipeline(
            steps=[
                ("preprocessor", make_preprocessor(X_eng)),
                (
                    "classifier",
                    LogisticRegression(
                        C=best_c,
                        max_iter=1500,
                        random_state=RANDOM_STATE,
                    ),
                ),
            ]
        )
        pipe.fit(X_eng.iloc[tr_idx], y[tr_idx])
        probs = pipe.predict_proba(X_eng.iloc[va_idx])[:, 1]
        up_oof[va_idx] = probs
        up_folds.append(fold_metrics(y[va_idx], probs))

    # Check nested-OOF Platt scaling for Upgraded LR
    up_logits = logit_from_prob(up_oof)
    platt_coef, platt_intercept, up_platt_oof = fit_platt_oof(up_logits, y)
    raw_brier = float(brier_score_loss(y, up_oof))
    platt_brier = float(brier_score_loss(y, up_platt_oof))
    raw_auc = float(roc_auc_score(y, up_oof))
    platt_auc = float(roc_auc_score(y, up_platt_oof))
    use_platt = platt_brier < (raw_brier - 1e-5) and platt_auc >= (raw_auc - 1e-4)

    promoted_oof = up_platt_oof if use_platt else up_oof
    promoted_folds = [
        fold_metrics(y[va_idx], promoted_oof[va_idx])
        for _, va_idx in skf.split(X_eng, y)
    ]

    # 3. Tree Benchmark (HistGradientBoostingClassifier)
    tree_folds: list[dict[str, float]] = []
    tree_oof = np.zeros(len(y), dtype=float)
    for tr_idx, va_idx in skf.split(X_eng, y):
        pipe = Pipeline(
            steps=[
                ("preprocessor", make_preprocessor(X_eng)),
                (
                    "classifier",
                    HistGradientBoostingClassifier(
                        max_depth=4,
                        learning_rate=0.05,
                        max_iter=200,
                        random_state=RANDOM_STATE,
                    ),
                ),
            ]
        )
        pipe.fit(X_eng.iloc[tr_idx], y[tr_idx])
        probs = pipe.predict_proba(X_eng.iloc[va_idx])[:, 1]
        tree_oof[va_idx] = probs
        tree_folds.append(fold_metrics(y[va_idx], probs))

    # Fit final promoted Upgraded LR on full cleaned dataset
    final_model = Pipeline(
        steps=[
            ("preprocessor", make_preprocessor(X_eng)),
            (
                "classifier",
                LogisticRegression(
                    C=best_c,
                    max_iter=1500,
                    random_state=RANDOM_STATE,
                ),
            ),
        ]
    )
    final_model.fit(X_eng, y)

    # Save artifacts
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(final_model, MODEL_PATH)

    monthly_charge_threshold = float(df_eng["MonthlyCharges"].quantile(0.80))
    scoring_summary = export_scored_customers(
        df_eng, promoted_oof, monthly_charge_threshold
    )

    cv_models = {
        "baseline_lr": {
            "label": "Baseline Logistic Regression",
            "deployed": False,
            "metrics": summarize_cv(base_folds),
        },
        "logistic_regression": {
            "label": f"Upgraded Logistic Regression (C={best_c}"
            + (", Platt)" if use_platt else ")"),
            "deployed": True,
            "metrics": summarize_cv(promoted_folds),
        },
        "tree_benchmark": {
            "label": "HistGradientBoosting Benchmark",
            "deployed": False,
            "metrics": summarize_cv(tree_folds),
        },
    }

    # Backward-compatible flat models dict for existing API/tests
    flat_models = {
        "majority_baseline": {
            "accuracy": round(float(1.0 - np.mean(y)), 6),
            "precision": 0.0,
            "recall": 0.0,
            "f1_score": 0.0,
            "roc_auc": 0.5,
        },
        "logistic_regression": {
            "accuracy": cv_models["logistic_regression"]["metrics"]["accuracy"]["mean"],
            "precision": cv_models["logistic_regression"]["metrics"]["precision"]["mean"],
            "recall": cv_models["logistic_regression"]["metrics"]["recall"]["mean"],
            "f1_score": cv_models["logistic_regression"]["metrics"]["f1"]["mean"],
            "roc_auc": cv_models["logistic_regression"]["metrics"]["roc_auc"]["mean"],
        },
        "tree_benchmark": {
            "accuracy": cv_models["tree_benchmark"]["metrics"]["accuracy"]["mean"],
            "precision": cv_models["tree_benchmark"]["metrics"]["precision"]["mean"],
            "recall": cv_models["tree_benchmark"]["metrics"]["recall"]["mean"],
            "f1_score": cv_models["tree_benchmark"]["metrics"]["f1"]["mean"],
            "roc_auc": cv_models["tree_benchmark"]["metrics"]["roc_auc"]["mean"],
        },
    }

    drivers = extract_feature_drivers(final_model, top_n=12)
    baseline_dist = compute_score_distribution(promoted_oof, bins=10)

    metrics_payload: dict[str, Any] = {
        "dataset": {
            "source": str(DATA_PATH.relative_to(PROJECT_ROOT)),
            "cleaned_rows": len(df_raw),
            "tenure_zero_rows": int(np.sum(df_raw["tenure"] == 0)),
            "positive_rate": round(float(np.mean(y)), 6),
        },
        "cv": {
            "n_splits": N_SPLITS,
            "stratified": True,
            "random_state": RANDOM_STATE,
            "tuned_c": best_c,
        },
        "platt": {
            "applied": use_platt,
            "coef": round(platt_coef, 8) if use_platt else 1.0,
            "intercept": round(platt_intercept, 8) if use_platt else 0.0,
            "raw_brier": round(raw_brier, 6),
            "platt_brier": round(platt_brier, 6),
        },
        "models": flat_models,
        "cv_models": cv_models,
        "best_model": "logistic_regression",
        "reliability_curve": {
            "uncalibrated": compute_reliability_curve(y, up_oof, bins=8),
            "promoted": compute_reliability_curve(y, promoted_oof, bins=8),
        },
        "gains_curve": compute_gains_curve(y, promoted_oof),
        "threshold_curve": compute_threshold_curve(y, promoted_oof),
        "threshold_vs_profit": compute_profit_curve(y, promoted_oof),
        "feature_drivers": drivers,
        "top_feature_importances": [
            {"feature": d["feature"], "importance": d["importance"]}
            for d in drivers[:8]
        ],
        "subgroup_audit": compute_subgroup_audit(df_eng, y, promoted_oof),
        "baseline_score_distribution": baseline_dist,
        "scored_customers": scoring_summary,
        "promotion_summary": {
            "promoted_model": "logistic_regression",
            "baseline_auc": cv_models["baseline_lr"]["metrics"]["roc_auc"]["mean"],
            "promoted_auc": cv_models["logistic_regression"]["metrics"]["roc_auc"]["mean"],
            "baseline_brier": cv_models["baseline_lr"]["metrics"]["brier_score"]["mean"],
            "promoted_brier": cv_models["logistic_regression"]["metrics"]["brier_score"]["mean"],
            "platt_applied": use_platt,
        },
        "profit_assumptions": {
            "profit_per_true_positive": PROFIT_PER_TRUE_POSITIVE,
            "intervention_cost_per_contact": INTERVENTION_COST,
            "formula": "TP * profit_per_true_positive - (TP + FP) * intervention_cost",
        },
    }
    write_json(METRICS_PATH, metrics_payload)

    # Copy metrics.json & scored_customers.json into frontend/public/data/
    FRONTEND_PUBLIC_DATA.mkdir(parents=True, exist_ok=True)
    shutil.copy2(METRICS_PATH, FRONTEND_PUBLIC_DATA / "metrics.json")
    shutil.copy2(SCORED_CUSTOMERS_PATH, FRONTEND_PUBLIC_DATA / "scored_customers.json")

    print(f"Cleaned rows: {len(df_raw)} (tenure==0 kept: {int(np.sum(df_raw['tenure'] == 0))})")
    print(f"Baseline LR CV AUC: {cv_models['baseline_lr']['metrics']['roc_auc']['mean']:.4f} | Brier: {cv_models['baseline_lr']['metrics']['brier_score']['mean']:.4f}")
    print(f"Upgraded LR CV AUC: {cv_models['logistic_regression']['metrics']['roc_auc']['mean']:.4f} | Brier: {cv_models['logistic_regression']['metrics']['brier_score']['mean']:.4f} | Platt: {use_platt}")
    print(f"Tree Bench  CV AUC: {cv_models['tree_benchmark']['metrics']['roc_auc']['mean']:.4f} | Brier: {cv_models['tree_benchmark']['metrics']['brier_score']['mean']:.4f}")


if __name__ == "__main__":
    main()
