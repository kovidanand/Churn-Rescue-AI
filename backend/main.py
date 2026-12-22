from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.services.ai_outreach import (
    draft_outreach_email,
    validate_guardrails,
)
from backend.services.firebase_db import get_campaign_history, save_campaign
from backend.services.optimizer import simulate_budget


BACKEND_DIR = Path(__file__).resolve().parent
METRICS_PATH = BACKEND_DIR / "ml" / "artifacts" / "metrics.json"
CUSTOMERS_PATH = BACKEND_DIR / "ml" / "artifacts" / "scored_customers.json"


class OutreachRequest(BaseModel):
    customer_id: str
    budget: float = Field(default=2000.0, ge=0)
    threshold: float = Field(default=0.50, ge=0, le=1)


class CampaignDecision(BaseModel):
    customer_id: str
    decision: Literal["approved", "dismissed"]
    offer_name: str
    email_body: str
    analyst_email: str = "demo-analyst@churnrescue.ai"


app = FastAPI(title="ChurnRescue AI", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "*",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@lru_cache(maxsize=1)
def _load_customers() -> list[dict[str, Any]]:
    if not CUSTOMERS_PATH.exists():
        raise FileNotFoundError(f"Scored customer artifact not found: {CUSTOMERS_PATH}")
    customers = json.loads(CUSTOMERS_PATH.read_text(encoding="utf-8"))
    if not isinstance(customers, list):
        raise ValueError("Scored customer artifact must be a JSON list")
    return customers


@lru_cache(maxsize=1)
def _load_metrics() -> dict[str, Any]:
    if not METRICS_PATH.exists():
        raise FileNotFoundError(f"Metrics artifact not found: {METRICS_PATH}")
    metrics = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    if not isinstance(metrics, dict):
        raise ValueError("Metrics artifact must be a JSON object")
    return metrics


def _customer_by_id(customer_id: str) -> dict[str, Any]:
    for customer in _load_customers():
        if customer["customerID"] == customer_id:
            return customer
    raise HTTPException(status_code=404, detail="Customer not found")


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/roi-simulation")
def roi_simulation(
    budget: float = Query(default=2000.0, ge=0),
    threshold: float = Query(default=0.50, ge=0, le=1),
) -> dict[str, Any]:
    return simulate_budget(_load_customers(), budget, threshold)


@app.get("/api/metrics")
def metrics() -> dict[str, Any]:
    return _load_metrics()


@app.post("/api/outreach/draft")
def outreach_draft(request: OutreachRequest) -> dict[str, Any]:
    customer = _customer_by_id(request.customer_id)
    simulation = simulate_budget(
        [customer],
        monthly_budget=request.budget,
        threshold=request.threshold,
    )
    enriched_customer = simulation["customers"][0]
    assigned_offer = enriched_customer["offer_name"]
    email_body = draft_outreach_email(customer, assigned_offer)
    return {
        "customer_id": request.customer_id,
        "offer_name": assigned_offer,
        "email_body": email_body,
        "guardrails": validate_guardrails(email_body, assigned_offer),
        "customer": enriched_customer,
    }


@app.post("/api/campaigns/approve")
def approve_campaign(request: CampaignDecision) -> dict[str, Any]:
    _customer_by_id(request.customer_id)
    record = save_campaign(request.model_dump())
    return {"saved": True, "campaign": record}


@app.get("/api/campaigns/history")
def campaign_history() -> list[dict[str, Any]]:
    return get_campaign_history()
