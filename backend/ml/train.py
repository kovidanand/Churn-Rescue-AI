from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_PATH = PROJECT_ROOT / "data" / "WA_Fn-UseC_-Telco-Customer-Churn.csv"
ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACTS_DIR / "model.joblib"
METRICS_PATH = ARTIFACTS_DIR / "metrics.json"
SCORED_CUSTOMERS_PATH = ARTIFACTS_DIR / "scored_customers.json"

RANDOM_STATE = 42
TOP_RISK_COUNT = 250
REPRESENTATIVE_COUNT = 50
PROFIT_PER_TRUE_POSITIVE = 500.0
INTERVENTION_COST = 50.0
THRESHOLDS = np.arange(0.30, 0.701, 0.05)

SCORE_COLUMNS = [
    "customerID",
    "tenure",
    "MonthlyCharges",
    "Contract",
    "InternetService",
    "TechSupport",
    "PaymentMethod",
]


def load_and_clean_data(path: Path) -> pd.DataFrame:
    """Load Telco churn data, clean TotalCharges, and encode the target."""
    df = pd.read_csv(path)
    required_columns = {"customerID", "TotalCharges", "Churn"}
    missing_columns = required_columns.difference(df.columns)
    if missing_columns:
        raise ValueError(f"Dataset is missing required columns: {sorted(missing_columns)}")

    df["TotalCharges"] = pd.to_numeric(df["TotalCharges"], errors="coerce")
    df = df.dropna(subset=["TotalCharges", "Churn"]).copy()

    churn_map = {"Yes": 1, "No": 0}
    unknown_churn = set(df["Churn"].dropna().unique()).difference(churn_map)
    if unknown_churn:
        raise ValueError(f"Unexpected Churn values: {sorted(unknown_churn)}")
    df["Churn"] = df["Churn"].map(churn_map).astype(int)

    if df["Churn"].nunique() != 2:
        raise ValueError("The target must contain both Churn classes")
    return df


def make_preprocessor(X: pd.DataFrame) -> ColumnTransformer:
    """Create preprocessing for numeric and categorical feature columns."""
    numeric_columns = X.select_dtypes(include=["number"]).columns.tolist()
    categorical_columns = X.select_dtypes(exclude=["number"]).columns.tolist()
    if not numeric_columns or not categorical_columns:
        raise ValueError("Expected both numeric and categorical feature columns")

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


def build_models(X: pd.DataFrame) -> dict[str, Any]:
    """Build the three candidate classifiers."""
    preprocessor = make_preprocessor(X)
    return {
        "majority_baseline": DummyClassifier(strategy="most_frequent"),
        "logistic_regression": Pipeline(
            steps=[
                ("preprocessor", preprocessor),
                (
                    "classifier",
                    LogisticRegression(
                        max_iter=1000,
                        random_state=RANDOM_STATE,
                        class_weight="balanced",
                    ),
                ),
            ]
        ),
        "random_forest": Pipeline(
            steps=[
                ("preprocessor", make_preprocessor(X)),
                (
                    "classifier",
                    RandomForestClassifier(
                        n_estimators=300,
                        random_state=RANDOM_STATE,
                        n_jobs=-1,
                        class_weight="balanced",
                    ),
                ),
            ]
        ),
    }


def calculate_metrics(
    y_true: pd.Series, y_pred: np.ndarray, y_probability: np.ndarray
) -> dict[str, float]:
    """Calculate the requested classification metrics."""
    return {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "precision": float(precision_score(y_true, y_pred, zero_division=0)),
        "recall": float(recall_score(y_true, y_pred, zero_division=0)),
        "f1_score": float(f1_score(y_true, y_pred, zero_division=0)),
        "roc_auc": float(roc_auc_score(y_true, y_probability)),
    }


def calculate_profit_curve(
    y_true: pd.Series, y_probability: np.ndarray
) -> list[dict[str, float | int]]:
    """Calculate profit at thresholds from 0.30 through 0.70."""
    curve: list[dict[str, float | int]] = []
    y_array = y_true.to_numpy()
    for threshold in THRESHOLDS:
        y_pred = (y_probability >= threshold).astype(int)
        true_positive = int(np.sum((y_array == 1) & (y_pred == 1)))
        false_positive = int(np.sum((y_array == 0) & (y_pred == 1)))
        profit = (
            true_positive * PROFIT_PER_TRUE_POSITIVE
            - (true_positive + false_positive) * INTERVENTION_COST
        )
        curve.append(
            {
                "threshold": round(float(threshold), 2),
                "predicted_positive": int(np.sum(y_pred)),
                "true_positive": true_positive,
                "false_positive": false_positive,
                "profit": round(float(profit), 2),
            }
        )
    return curve


def extract_feature_importances(
    model: Any, top_n: int = 8
) -> list[dict[str, float | str]]:
    """Extract absolute coefficient or tree feature importances."""
    if isinstance(model, Pipeline):
        classifier = model.named_steps["classifier"]
        feature_names = model.named_steps["preprocessor"].get_feature_names_out()
        if isinstance(classifier, LogisticRegression):
            importances = np.abs(classifier.coef_[0])
        elif isinstance(classifier, RandomForestClassifier):
            importances = classifier.feature_importances_
        else:
            return []
    else:
        return []

    readable_names = [
        name.removeprefix("numeric__").removeprefix("categorical__")
        for name in feature_names
    ]
    order = np.argsort(importances)[::-1][:top_n]
    return [
        {
            "feature": readable_names[index],
            "importance": round(float(importances[index]), 8),
        }
        for index in order
    ]


def build_risk_reasons(
    row: pd.Series, monthly_charge_threshold: float
) -> list[str]:
    """Build 2-3 human-readable explanations from customer attributes."""
    reasons: list[str] = []
    if row["Contract"] == "Month-to-month":
        reasons.append("Month-to-month contract")
    if row["TechSupport"] == "No":
        reasons.append("No tech support")
    if float(row["MonthlyCharges"]) >= monthly_charge_threshold:
        reasons.append("High monthly bill")
    if row["InternetService"] == "Fiber optic":
        reasons.append("Fiber optic internet")
    if row["PaymentMethod"] == "Electronic check":
        reasons.append("Electronic check payment")
    if float(row["tenure"]) < 12:
        reasons.append("Short customer tenure")

    if len(reasons) < 2:
        reasons.append("Elevated predicted churn risk")
    if len(reasons) < 2:
        reasons.append("Risk profile differs from retained customers")
    return reasons[:3]


def export_scored_customers(
    X_test: pd.DataFrame,
    y_probability: np.ndarray,
    monthly_charge_threshold: float,
) -> dict[str, int]:
    """Export top-risk and representative test customers."""
    scored = X_test[SCORE_COLUMNS].copy()
    scored["churn_probability"] = y_probability
    scored = scored.sort_values(
        ["churn_probability", "customerID"], ascending=[False, True]
    )

    top_risk = scored.head(TOP_RISK_COUNT)
    remaining = scored.iloc[len(top_risk) :]
    if len(remaining) >= REPRESENTATIVE_COUNT:
        representative_indices = np.linspace(
            0, len(remaining) - 1, REPRESENTATIVE_COUNT, dtype=int
        )
        representative = remaining.iloc[representative_indices]
    else:
        representative = remaining

    selected = pd.concat([top_risk, representative]).drop_duplicates(
        subset=["customerID"]
    )
    selected["top_risk_reasons"] = selected.apply(
        lambda row: build_risk_reasons(row, monthly_charge_threshold), axis=1
    )

    records = selected[
        SCORE_COLUMNS + ["churn_probability", "top_risk_reasons"]
    ].to_dict(orient="records")
    for record in records:
        record["churn_probability"] = round(float(record["churn_probability"]), 6)
        record["tenure"] = int(record["tenure"])
        record["MonthlyCharges"] = round(float(record["MonthlyCharges"]), 2)

    with SCORED_CUSTOMERS_PATH.open("w", encoding="utf-8") as file:
        json.dump(records, file, indent=2, allow_nan=False)

    return {
        "top_risk": len(top_risk),
        "representative": len(representative),
        "exported": len(records),
    }


def write_json(path: Path, payload: dict[str, Any]) -> None:
    """Write JSON without non-standard numeric values."""
    with path.open("w", encoding="utf-8") as file:
        json.dump(payload, file, indent=2, allow_nan=False)


def main() -> None:
    """Train, evaluate, select, and export ChurnRescue AI artifacts."""
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"Telco dataset not found at {DATA_PATH}")

    df = load_and_clean_data(DATA_PATH)
    train_df, test_df = train_test_split(
        df,
        test_size=0.20,
        random_state=RANDOM_STATE,
        stratify=df["Churn"],
    )

    X_train = train_df.drop(columns=["Churn", "customerID"])
    y_train = train_df["Churn"]
    X_test = test_df.drop(columns=["Churn", "customerID"])
    y_test = test_df["Churn"]

    models = build_models(X_train)
    evaluation: dict[str, dict[str, float]] = {}
    fitted_models: dict[str, Any] = {}
    probabilities: dict[str, np.ndarray] = {}

    for name, model in models.items():
        model.fit(X_train, y_train)
        y_probability = model.predict_proba(X_test)[:, 1]
        y_pred = model.predict(X_test)
        fitted_models[name] = model
        probabilities[name] = y_probability
        evaluation[name] = calculate_metrics(y_test, y_pred, y_probability)

    best_model_name = max(
        evaluation,
        key=lambda name: (
            evaluation[name]["roc_auc"],
            evaluation[name]["f1_score"],
            evaluation[name]["accuracy"],
        ),
    )
    best_model = fitted_models[best_model_name]
    best_probability = probabilities[best_model_name]

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(best_model, MODEL_PATH)

    monthly_charge_threshold = float(X_train["MonthlyCharges"].quantile(0.80))
    scoring_summary = export_scored_customers(
        test_df.drop(columns=["Churn"]),
        best_probability,
        monthly_charge_threshold,
    )

    metrics_payload = {
        "dataset": {
            "source": str(DATA_PATH.relative_to(PROJECT_ROOT)),
            "cleaned_rows": len(df),
            "train_rows": len(train_df),
            "test_rows": len(test_df),
            "positive_rate": round(float(df["Churn"].mean()), 6),
        },
        "split": {
            "test_size": 0.20,
            "random_state": RANDOM_STATE,
            "stratified": True,
        },
        "models": evaluation,
        "best_model": best_model_name,
        "threshold_vs_profit": calculate_profit_curve(y_test, best_probability),
        "top_feature_importances": extract_feature_importances(best_model),
        "scored_customers": scoring_summary,
        "profit_assumptions": {
            "profit_per_true_positive": PROFIT_PER_TRUE_POSITIVE,
            "intervention_cost_per_contact": INTERVENTION_COST,
            "formula": "TP * profit_per_true_positive - (TP + FP) * intervention_cost",
        },
    }
    write_json(METRICS_PATH, metrics_payload)

    print(f"Best model: {best_model_name}")
    print(f"ROC-AUC: {evaluation[best_model_name]['roc_auc']:.4f}")
    print(f"Artifacts written to: {ARTIFACTS_DIR}")


if __name__ == "__main__":
    main()
