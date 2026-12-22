from __future__ import annotations

from typing import Any, TypedDict


class OfferEconomics(TypedDict):
    offer_name: str
    offer_cost: float
    save_rate: float
    expected_6m_saved_revenue: float
    net_expected_profit: float
    eligible: bool
    allocated: bool


SEGMENT_NAMES = (
    "Concierge Support",
    "Loyalty Discount 15% (3 mo)",
    "Onboarding Guide",
    "No Offer / Protect Margin",
)


def _offer_economics(
    customer: dict[str, Any], threshold: float
) -> OfferEconomics:
    probability = float(customer["churn_probability"])
    monthly_charges = float(customer["MonthlyCharges"])
    tenure = int(customer["tenure"])
    contract = str(customer["Contract"])
    tech_support = str(customer["TechSupport"])

    if probability >= threshold and monthly_charges >= 70 and tech_support == "No":
        offer_name = "Concierge Support"
        offer_cost = 10.0
        save_rate = 0.35
    elif (
        probability >= threshold
        and contract == "Month-to-month"
    ):
        offer_name = "Loyalty Discount 15% (3 mo)"
        offer_cost = 0.15 * 3 * monthly_charges
        save_rate = 0.45
    elif 0.35 <= probability < threshold and tenure <= 12:
        offer_name = "Onboarding Guide"
        offer_cost = 0.0
        save_rate = 0.20
    else:
        offer_name = "No Offer / Protect Margin"
        offer_cost = 0.0
        save_rate = 0.0

    expected_savings = probability * save_rate * (6 * monthly_charges)
    if offer_cost >= expected_savings and offer_name != "No Offer / Protect Margin":
        offer_name = "No Offer / Protect Margin"
        offer_cost = 0.0
        save_rate = 0.0
        expected_savings = 0.0

    return {
        "offer_name": offer_name,
        "offer_cost": round(offer_cost, 2),
        "save_rate": save_rate,
        "expected_6m_saved_revenue": round(expected_savings, 2),
        "net_expected_profit": round(expected_savings - offer_cost, 2),
        "eligible": offer_name != "No Offer / Protect Margin",
        "allocated": False,
    }


def simulate_budget(
    customers: list[dict[str, Any]],
    monthly_budget: float = 2000.0,
    threshold: float = 0.50,
) -> dict[str, Any]:
    """Assign offers and allocate the monthly budget by net expected profit."""
    if monthly_budget < 0:
        raise ValueError("monthly_budget must be non-negative")
    if not 0 <= threshold <= 1:
        raise ValueError("threshold must be between 0 and 1")

    enriched: list[dict[str, Any]] = []
    for source_customer in customers:
        customer = dict(source_customer)
        economics = _offer_economics(customer, threshold)
        customer.update(economics)
        enriched.append(customer)

    eligible = sorted(
        (customer for customer in enriched if customer["eligible"]),
        key=lambda customer: (
            -float(customer["net_expected_profit"]),
            str(customer["customerID"]),
        ),
    )

    remaining_budget = float(monthly_budget)
    recommended_spend = 0.0
    projected_net_savings = 0.0
    for customer in eligible:
        offer_cost = float(customer["offer_cost"])
        if offer_cost <= remaining_budget:
            customer["allocated"] = True
            remaining_budget -= offer_cost
            recommended_spend += offer_cost
            projected_net_savings += float(customer["net_expected_profit"])

    segment_breakdown: list[dict[str, Any]] = []
    for segment_name in SEGMENT_NAMES:
        segment_customers = [
            customer
            for customer in enriched
            if customer["offer_name"] == segment_name
        ]
        allocated = [
            customer for customer in segment_customers if customer["allocated"]
        ]
        segment_breakdown.append(
            {
                "offer_name": segment_name,
                "customers": len(segment_customers),
                "allocated": len(allocated),
                "spend": round(
                    sum(float(customer["offer_cost"]) for customer in allocated), 2
                ),
                "projected_net_savings": round(
                    sum(
                        float(customer["net_expected_profit"])
                        for customer in allocated
                    ),
                    2,
                ),
            }
        )

    at_risk_mrr = round(
        sum(
            float(customer["MonthlyCharges"])
            for customer in enriched
            if float(customer["churn_probability"]) >= threshold
        ),
        2,
    )
    roi_multiplier = (
        round(projected_net_savings / recommended_spend, 2)
        if recommended_spend > 0
        else 0.0
    )
    return {
        "summary": {
            "at_risk_mrr": at_risk_mrr,
            "recommended_spend": round(recommended_spend, 2),
            "projected_net_savings": round(projected_net_savings, 2),
            "roi_multiplier": roi_multiplier,
            "customers_targeted": sum(
                1 for customer in enriched if customer["allocated"]
            ),
        },
        "segment_breakdown": segment_breakdown,
        "customers": enriched,
    }
