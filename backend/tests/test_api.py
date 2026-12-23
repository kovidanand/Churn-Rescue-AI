from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from backend.main import app
from backend.services.ai_outreach import validate_guardrails


client = TestClient(app)
CUSTOMERS_PATH = (
    Path(__file__).resolve().parents[1]
    / "ml"
    / "artifacts"
    / "scored_customers.json"
)
CUSTOMER_ID = json.loads(CUSTOMERS_PATH.read_text(encoding="utf-8"))[0]["customerID"]


def test_health() -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_roi_simulation() -> None:
    response = client.get("/api/roi-simulation", params={"budget": 2000})
    assert response.status_code == 200
    payload = response.json()
    assert set(payload["summary"]) == {
        "at_risk_mrr",
        "recommended_spend",
        "projected_net_savings",
        "roi_multiplier",
        "customers_targeted",
    }
    assert len(payload["segment_breakdown"]) == 4


def test_metrics() -> None:
    response = client.get("/api/metrics")
    assert response.status_code == 200
    assert response.json()["best_model"] == "logistic_regression"


def test_outreach_draft() -> None:
    response = client.post(
        "/api/outreach/draft",
        json={"customer_id": CUSTOMER_ID, "budget": 2000, "threshold": 0.50},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["customer_id"] == CUSTOMER_ID
    assert payload["guardrails"]["passed"] is True
    assert payload["email_body"]


def test_campaign_approve_and_history() -> None:
    approval = client.post(
        "/api/campaigns/approve",
        json={
            "customer_id": CUSTOMER_ID,
            "decision": "approved",
            "offer_name": "Concierge Support",
            "email_body": "We would like to help.",
        },
    )
    assert approval.status_code == 200
    assert approval.json()["saved"] is True
    assert approval.json()["campaign"]["analyst_email"] == ""

    history = client.get("/api/campaigns/history")
    assert history.status_code == 200
    assert any(
        record["customer_id"] == CUSTOMER_ID
        for record in history.json()
    )


def test_guardrail_logic() -> None:
    concierge = validate_guardrails(
        "This offer includes a 20% off discount.",
        "Concierge Support",
    )
    assert concierge["passed"] is False

    loyalty = validate_guardrails(
        "You qualify for 20% off.",
        "Loyalty Discount 15% (3 mo)",
    )
    assert loyalty["passed"] is False

    refund = validate_guardrails(
        "We promise a full refund.",
        "Onboarding Guide",
    )
    assert refund["passed"] is False
