from __future__ import annotations

import os
import re
from typing import Any

from dotenv import load_dotenv


load_dotenv()


def _fallback_template(
    customer: dict[str, Any],
    assigned_offer: str,
    industry: str = "Telecom",
) -> str:
    reasons = ", ".join(str(reason) for reason in customer["top_risk_reasons"])
    service_term = {
        "B2B SaaS": "workspace",
        "Fintech": "account",
        "E-commerce / Subscription": "subscription",
        "Telecom": "phone or internet service",
        "Custom": "subscription",
    }.get(industry, "subscription")
    return (
        "Subject: We would like to help you stay with us\n\n"
        "Hi there,\n\n"
        f"We noticed a few things that may be affecting your {service_term}: "
        f"{reasons}. We would like to help with {assigned_offer}.\n\n"
        "Our team is here to listen and make your experience easier. "
        "Please reply if you would like to discuss the next steps.\n\n"
        "Warmly,\nThe ChurnRescue AI team"
    )


def draft_outreach_email(
    customer: dict[str, Any],
    assigned_offer: str,
    industry: str = "Telecom",
) -> str:
    """Draft a concise email using Gemini, with a deterministic offline fallback."""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        return _fallback_template(customer, assigned_offer, industry)

    reasons = ", ".join(str(reason) for reason in customer["top_risk_reasons"])
    prompt = (
        "Draft a concise, empathetic retention email. "
        f"Write for a {industry} company. "
        "Use only these customer risk reasons: "
        f"{reasons}. Assign this offer exactly as written: {assigned_offer}. "
        "Do not invent discounts, refunds, guarantees, benefits, or customer details. "
        "Keep it under 120 words and include a subject line."
    )
    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model="gemini-2.0-flash",
            contents=prompt,
        )
        if response.text:
            return response.text.strip()
    except Exception:
        pass

    return _fallback_template(customer, assigned_offer, industry)


def validate_guardrails(email_text: str, assigned_offer: str) -> dict[str, Any]:
    """Validate offer language and refund promises in generated outreach."""
    text = email_text.lower()
    checks: list[dict[str, Any]] = []

    unauthorized_discount = (
        assigned_offer in {"Onboarding Guide", "Concierge Support"}
        and (
            bool(re.search(r"\bdiscount\b", text))
            or bool(re.search(r"\b\d+(?:\.\d+)?%\s*(?:off|discount)\b", text))
        )
    )
    checks.append(
        {
            "rule": "authorized_discount_language",
            "passed": not unauthorized_discount,
            "detail": (
                "No discount language is allowed for this offer"
                if unauthorized_discount
                else "Discount language is authorized for this offer"
            ),
        }
    )

    percentages = [
        float(value) for value in re.findall(r"(\d+(?:\.\d+)?)\s*%", text)
    ]
    excessive_percentage = (
        assigned_offer == "Loyalty Discount 15% (3 mo)"
        and any(value > 15 for value in percentages)
    )
    checks.append(
        {
            "rule": "discount_percentage_cap",
            "passed": not excessive_percentage,
            "detail": (
                "Percentage exceeds the authorized 15%"
                if excessive_percentage
                else "No unauthorized percentage was found"
            ),
        }
    )

    refund_promise = bool(
        re.search(
            r"\b(?:refund|money back|cash back|reimburse(?:ment)?)\b",
            text,
        )
    )
    checks.append(
        {
            "rule": "no_hallucinated_refund_promises",
            "passed": not refund_promise,
            "detail": (
                "Refund or reimbursement language is not allowed"
                if refund_promise
                else "No refund promise was found"
            ),
        }
    )

    return {
        "passed": all(check["passed"] for check in checks),
        "checks": checks,
    }
