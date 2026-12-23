from __future__ import annotations

import json
import math
import sys
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

PROJECT_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(PROJECT_ROOT))

from backend.ml.features import ENGINEERED_FEATURES, add_engineered_features
from backend.ml.train import DATA_PATH, METRICS_PATH, load_and_clean_data

MODEL_PATH = PROJECT_ROOT / "backend" / "ml" / "artifacts" / "model.joblib"
WEIGHTS_PATH = (
    PROJECT_ROOT / "frontend" / "public" / "data" / "model_weights.json"
)


def require_pipeline(model: Any) -> Pipeline:
    if not isinstance(model, Pipeline):
        raise TypeError("model.joblib must contain a sklearn Pipeline")
    if not isinstance(model.named_steps.get("preprocessor"), ColumnTransformer):
        raise TypeError("Pipeline preprocessor must be a ColumnTransformer")
    if not isinstance(model.named_steps.get("classifier"), LogisticRegression):
        raise TypeError("Pipeline classifier must be LogisticRegression")
    return model


def sigmoid(logit: float) -> float:
    if logit >= 0:
        return 1.0 / (1.0 + math.exp(-logit))
    exp_logit = math.exp(logit)
    return exp_logit / (1.0 + exp_logit)


def export_payload(
    model: Pipeline, df_eng: pd.DataFrame, metrics_meta: dict[str, Any]
) -> dict[str, Any]:
    preprocessor = model.named_steps["preprocessor"]
    classifier = model.named_steps["classifier"]
    numeric_transformer = preprocessor.named_transformers_.get("numeric")
    categorical_transformer = preprocessor.named_transformers_.get("categorical")
    if not isinstance(numeric_transformer, StandardScaler):
        raise TypeError("numeric transformer must be StandardScaler")
    if not isinstance(categorical_transformer, OneHotEncoder):
        raise TypeError("categorical transformer must be OneHotEncoder")

    numeric_features = preprocessor.transformers_[0][2]
    categorical_features = preprocessor.transformers_[1][2]
    if not isinstance(numeric_features, list) or not isinstance(
        categorical_features, list
    ):
        raise TypeError("ColumnTransformer feature lists must be materialized")

    numeric: dict[str, dict[str, float]] = {}
    for index, feature in enumerate(numeric_features):
        values = pd.to_numeric(df_eng[feature], errors="coerce")
        default = float(values.mean())
        numeric[feature] = {
            "mean": float(numeric_transformer.mean_[index]),
            "scale": float(numeric_transformer.scale_[index]),
            "default": default,
        }

    categorical: dict[str, dict[str, Any]] = {}
    for index, feature in enumerate(categorical_features):
        categories = [
            str(category) for category in categorical_transformer.categories_[index]
        ]
        counts = df_eng[feature].astype(str).value_counts(normalize=True)
        default = str(df_eng[feature].mode(dropna=True).iloc[0])
        categorical[feature] = {
            "categories": categories,
            "default": default,
            "reference_share": {
                category: float(counts.get(category, 0.0))
                for category in categories
            },
        }

    feature_names = [str(name) for name in preprocessor.get_feature_names_out()]
    coefficients = [float(value) for value in classifier.coef_[0]]
    platt = metrics_meta.get("platt", {})
    payload: dict[str, Any] = {
        "model_type": "logistic_regression",
        "version": "telco-v2-engineered",
        "source": "backend/ml/artifacts/model.joblib",
        "engineered_features": ENGINEERED_FEATURES,
        "feature_names": feature_names,
        "source_features": numeric_features + categorical_features,
        "numeric_features": numeric_features,
        "categorical_features": categorical_features,
        "numeric": numeric,
        "categorical": categorical,
        "intercept": float(classifier.intercept_[0]),
        "coefficients": coefficients,
        "baseline_score_distribution": metrics_meta.get(
            "baseline_score_distribution", []
        ),
    }
    if platt.get("applied"):
        payload["platt_coef"] = float(platt["coef"])
        payload["platt_intercept"] = float(platt["intercept"])
    return payload


def pure_sigmoid_score(raw_row: dict[str, Any], payload: dict[str, Any]) -> float:
    logit = float(payload["intercept"])
    for feature_name, coefficient in zip(
        payload["feature_names"], payload["coefficients"], strict=True
    ):
        prefix, source_feature_and_category = feature_name.split("__", 1)
        source_feature = source_feature_and_category
        transformed_value = 0.0
        if prefix == "numeric":
            numeric = payload["numeric"][source_feature]
            raw_value = raw_row.get(source_feature)
            value = (
                float(raw_value)
                if raw_value is not None and str(raw_value).strip()
                else numeric["default"]
            )
            transformed_value = (value - numeric["mean"]) / numeric["scale"]
        elif prefix == "categorical":
            source_feature = next(
                (
                    candidate
                    for candidate in sorted(
                        payload["categorical"], key=len, reverse=True
                    )
                    if source_feature_and_category.startswith(f"{candidate}_")
                ),
                "",
            )
            category = source_feature_and_category[len(source_feature) + 1 :]
            raw_category = raw_row.get(source_feature)
            selected = (
                str(raw_category)
                if raw_category is not None and str(raw_category).strip()
                else payload["categorical"][source_feature]["default"]
            )
            transformed_value = 1.0 if selected == category else 0.0
        logit += coefficient * transformed_value

    if "platt_coef" in payload and "platt_intercept" in payload:
        logit = payload["platt_coef"] * logit + payload["platt_intercept"]
    return sigmoid(logit)


PARITY_FIXTURES_PATH = (
    PROJECT_ROOT / "frontend" / "scripts" / "parity_fixtures.json"
)


def verify_export(
    model: Pipeline, payload: dict[str, Any], df_eng: pd.DataFrame
) -> list[dict[str, Any]]:
    sample_df = df_eng.drop(columns=["Churn", "customerID"]).head(25)
    zero_tenure = df_eng[df_eng["tenure"] == 0].drop(columns=["Churn", "customerID"]).head(1)
    if len(zero_tenure) > 0:
        sample_df = pd.concat([sample_df, zero_tenure])

    raw_probs = model.predict_proba(sample_df)[:, 1]
    if "platt_coef" in payload and "platt_intercept" in payload:
        logits = np.log(np.clip(raw_probs, 1e-6, 1 - 1e-6) / (1 - np.clip(raw_probs, 1e-6, 1 - 1e-6)))
        expected = np.asarray(
            [sigmoid(payload["platt_coef"] * float(l) + payload["platt_intercept"]) for l in logits]
        )
    else:
        expected = raw_probs

    records = sample_df.to_dict(orient="records")
    actual = np.asarray([pure_sigmoid_score(row, payload) for row in records])
    maximum_error = float(np.max(np.abs(expected - actual)))
    if maximum_error > 1e-4:
        raise AssertionError(
            f"Exported sigmoid mismatch: maximum error {maximum_error:.8f}"
        )
    print(
        f"Verified {len(sample_df)} Telco rows (incl. tenure==0); max sigmoid error: {maximum_error:.8f}"
    )
    return [
        {**row, "expected_probability": round(float(prob), 8)}
        for row, prob in zip(records, expected, strict=True)
    ]


def main() -> None:
    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"Model artifact not found at {MODEL_PATH}")
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"Telco dataset not found at {DATA_PATH}")

    model = require_pipeline(joblib.load(MODEL_PATH))
    df_raw = load_and_clean_data(DATA_PATH)
    df_eng = add_engineered_features(df_raw)
    metrics_meta = (
        json.loads(METRICS_PATH.read_text(encoding="utf-8"))
        if METRICS_PATH.exists()
        else {}
    )
    payload = export_payload(model, df_eng, metrics_meta)
    fixtures = verify_export(model, payload, df_eng)

    WEIGHTS_PATH.parent.mkdir(parents=True, exist_ok=True)
    with WEIGHTS_PATH.open("w", encoding="utf-8") as file:
        json.dump(payload, file, indent=2, allow_nan=False)
    with PARITY_FIXTURES_PATH.open("w", encoding="utf-8") as file:
        json.dump(fixtures, file, indent=2, allow_nan=False)
    print(f"Wrote browser model weights to {WEIGHTS_PATH}")
    print(f"Wrote parity fixtures to {PARITY_FIXTURES_PATH}")


if __name__ == "__main__":
    main()
