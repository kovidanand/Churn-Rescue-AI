from __future__ import annotations

import numpy as np
import pandas as pd


ADDON_SERVICE_COLUMNS = [
    "OnlineSecurity",
    "OnlineBackup",
    "DeviceProtection",
    "TechSupport",
    "StreamingTV",
    "StreamingMovies",
]

ENGINEERED_FEATURES = [
    "avg_charge_ratio",
    "services_count",
    "tenure_bucket",
    "is_auto_pay",
    "is_new_monthly",
]

RAW_NUMERIC_FEATURES = ["SeniorCitizen", "tenure", "MonthlyCharges", "TotalCharges"]

HUMAN_FEATURE_LABELS: dict[str, str] = {
    "tenure": "Customer Tenure (months)",
    "MonthlyCharges": "Monthly Charges ($)",
    "TotalCharges": "Total Charges ($)",
    "SeniorCitizen": "Senior Citizen",
    "avg_charge_ratio": "Monthly bill vs. historical average",
    "services_count": "Active add-on services count",
    "is_auto_pay": "Automatic payment enabled",
    "is_new_monthly": "New month-to-month account (<= 12 mo)",
    "tenure_bucket_0-3m": "Brand-new tenure (0–3 mo)",
    "tenure_bucket_4-12m": "Early tenure (4–12 mo)",
    "tenure_bucket_13-24m": "Mid tenure (13–24 mo)",
    "tenure_bucket_25m+": "Long-term tenure (25+ mo)",
    "Contract_Month-to-month": "Month-to-month contract",
    "Contract_One year": "One-year contract",
    "Contract_Two year": "Two-year contract",
    "InternetService_Fiber optic": "Fiber optic internet",
    "InternetService_DSL": "DSL internet",
    "InternetService_No": "No internet service",
    "TechSupport_No": "No tech support",
    "TechSupport_Yes": "Tech support enabled",
    "OnlineSecurity_No": "No online security",
    "OnlineSecurity_Yes": "Online security enabled",
    "PaymentMethod_Electronic check": "Electronic check payment",
    "PaymentMethod_Mailed check": "Mailed check payment",
    "PaymentMethod_Bank transfer (automatic)": "Auto bank transfer",
    "PaymentMethod_Credit card (automatic)": "Auto credit card",
}


def human_feature_label(raw_name: str) -> str:
    cleaned = raw_name.removeprefix("numeric__").removeprefix("categorical__")
    if cleaned in HUMAN_FEATURE_LABELS:
        return HUMAN_FEATURE_LABELS[cleaned]
    return cleaned.replace("_", " ").strip()


def add_engineered_features(df: pd.DataFrame) -> pd.DataFrame:
    """Compute leak-free row-level retention signals."""
    out = df.copy()
    tenure = pd.to_numeric(out["tenure"], errors="coerce").fillna(0.0)
    monthly = pd.to_numeric(out["MonthlyCharges"], errors="coerce").fillna(0.0)
    total = pd.to_numeric(out["TotalCharges"], errors="coerce").fillna(0.0)

    denom = np.maximum(total / np.maximum(tenure, 1.0), 1.0)
    ratio = np.where(tenure == 0, 1.0, monthly / denom)
    out["avg_charge_ratio"] = np.asarray(ratio, dtype=float)

    services = np.zeros(len(out), dtype=float)
    for col in ADDON_SERVICE_COLUMNS:
        if col in out.columns:
            services += (out[col].astype(str) == "Yes").astype(float).to_numpy()
    out["services_count"] = services

    out["tenure_bucket"] = np.select(
        [tenure <= 3, tenure <= 12, tenure <= 24],
        ["0-3m", "4-12m", "13-24m"],
        default="25m+",
    )

    payment = (
        out["PaymentMethod"].astype(str).str.lower()
        if "PaymentMethod" in out.columns
        else pd.Series("", index=out.index)
    )
    out["is_auto_pay"] = payment.str.contains("automatic", na=False).astype(float)

    contract = (
        out["Contract"].astype(str)
        if "Contract" in out.columns
        else pd.Series("", index=out.index)
    )
    out["is_new_monthly"] = (
        (contract == "Month-to-month") & (tenure <= 12)
    ).astype(float)

    return out
