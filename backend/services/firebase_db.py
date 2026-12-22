from __future__ import annotations

import json
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


BACKEND_DIR = Path(__file__).resolve().parents[1]
PROJECT_ROOT = BACKEND_DIR.parent
SERVICE_ACCOUNT_PATH = PROJECT_ROOT / "service_account.json"
LOCAL_HISTORY_PATH = BACKEND_DIR / "data" / "approved_campaigns.json"
_LOCAL_LOCK = threading.Lock()


def _firebase_client() -> Any | None:
    if not SERVICE_ACCOUNT_PATH.exists():
        return None
    try:
        import firebase_admin
        from firebase_admin import credentials, firestore

        if not firebase_admin._apps:
            firebase_admin.initialize_app(
                credentials.Certificate(str(SERVICE_ACCOUNT_PATH))
            )
        return firestore.client()
    except Exception:
        return None


def save_campaign(campaign: dict[str, Any]) -> dict[str, Any]:
    """Persist a campaign in Firestore when configured, otherwise local JSON."""
    record = {
        **campaign,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    client = _firebase_client()
    if client is not None:
        try:
            client.collection("campaigns").add(record)
            return record
        except Exception:
            pass

    with _LOCAL_LOCK:
        LOCAL_HISTORY_PATH.parent.mkdir(parents=True, exist_ok=True)
        history = []
        if LOCAL_HISTORY_PATH.exists():
            history = json.loads(LOCAL_HISTORY_PATH.read_text(encoding="utf-8"))
        history.append(record)
        LOCAL_HISTORY_PATH.write_text(
            json.dumps(history, indent=2, allow_nan=False),
            encoding="utf-8",
        )
    return record


def get_campaign_history() -> list[dict[str, Any]]:
    """Read campaign history from Firestore or the local fallback."""
    client = _firebase_client()
    if client is not None:
        try:
            docs = client.collection("campaigns").order_by("timestamp").stream()
            return [dict(doc.to_dict()) for doc in docs]
        except Exception:
            pass

    with _LOCAL_LOCK:
        if not LOCAL_HISTORY_PATH.exists():
            return []
        history = json.loads(LOCAL_HISTORY_PATH.read_text(encoding="utf-8"))
        if not isinstance(history, list):
            raise ValueError("Local campaign history is not a JSON list")
        return history
