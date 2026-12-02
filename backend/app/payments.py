"""Stripe Checkout and webhooks.

Stripe handles card payments only. PayPal stays a separate provider and can be
added later without changing these records: every payment row carries a
provider field.
"""

from __future__ import annotations

import datetime as dt
import logging
import os
import time

import stripe
from fastapi import APIRouter, Depends, HTTPException, Request

from .db import get_db, utcnow
from .verification import app_origin

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/stripe", tags=["stripe"])

MONTHLY_MIN_CENTS = 300
MONTHLY_MAX_CENTS = 500
STRIPE_SECRET_KEY = os.environ.get("STRIPE_SECRET_KEY", "").strip()
STRIPE_WEBHOOK_SECRET = os.environ.get("STRIPE_WEBHOOK_SECRET", "").strip()

if STRIPE_SECRET_KEY:
    stripe.api_key = STRIPE_SECRET_KEY
    stripe.max_network_retries = 1


def stripe_configured() -> bool:
    return bool(STRIPE_SECRET_KEY)


def stripe_webhook_configured() -> bool:
    return bool(STRIPE_WEBHOOK_SECRET)


def _require_stripe() -> None:
    if not stripe_configured():
        raise HTTPException(
            status_code=503,
            detail="Card giving is not open yet. Use the pledge form and the ministry will follow up.",
        )


def _stripe_error(error: Exception) -> HTTPException:
    logger.exception("Stripe request failed")
    return HTTPException(
        status_code=502,
        detail="The card processor could not open checkout just now. Please try again.",
    )


def donation_checkout(
    *,
    pledge_id: int,
    campaign_title: str,
    amount_cents: int,
    name: str,
    email: str,
    note: str,
) -> str:
    _require_stripe()
    metadata = {
        "kind": "donation",
        "pledge_id": str(pledge_id),
    }
    try:
        session = stripe.checkout.Session.create(
            mode="payment",
            payment_method_types=["card"],
            line_items=[
                {
                    "price_data": {
                        "currency": "usd",
                        "product_data": {"name": f"Gift to {campaign_title}"},
                        "unit_amount": amount_cents,
                    },
                    "quantity": 1,
                }
            ],
            customer_email=email or None,
            client_reference_id=str(pledge_id),
            metadata=metadata,
            payment_intent_data={"metadata": metadata},
            success_url=f"{app_origin()}/give?paid=1",
            cancel_url=f"{app_origin()}/give?cancelled=1",
        )
    except Exception as error:
        raise _stripe_error(error) from error
    return str(session.url or "")


def monthly_checkout(
    *,
    seller_id: int,
    member_email: str,
    amount_cents: int,
) -> str:
    _require_stripe()
    amount_cents = max(MONTHLY_MIN_CENTS, min(MONTHLY_MAX_CENTS, amount_cents))
    metadata = {
        "kind": "market_monthly",
        "seller_id": str(seller_id),
    }
    try:
        session = stripe.checkout.Session.create(
            mode="subscription",
            payment_method_types=["card"],
            line_items=[
                {
                    "price_data": {
                        "currency": "usd",
                        "product_data": {"name": "Community market monthly support"},
                        "unit_amount": amount_cents,
                        "recurring": {"interval": "month"},
                    },
                    "quantity": 1,
                }
            ],
            customer_email=member_email,
            client_reference_id=str(seller_id),
            metadata=metadata,
            subscription_data={"metadata": metadata},
            success_url=f"{app_origin()}/market/account?support=active",
            cancel_url=f"{app_origin()}/market/account?support=cancelled",
        )
    except Exception as error:
        raise _stripe_error(error) from error
    return str(session.url or "")


def _period_end(period: str) -> str:
    year, month = (int(part) for part in period.split("-", 1))
    next_month = dt.date(year + (month == 12), 1 if month == 12 else month + 1, 1)
    return (next_month - dt.timedelta(days=1)).isoformat()


def _mark_monthly_paid(db, seller_id: int, period: str, amount_cents: int, reference: str) -> None:
    existing = db.execute(
        "SELECT id FROM market_fees WHERE seller_id = ? AND kind = 'monthly' AND period = ?",
        (seller_id, period),
    ).fetchone()
    if existing:
        db.execute(
            "UPDATE market_fees SET status = 'paid', amount_cents = ?, provider = 'stripe', "
            "provider_ref = ?, paid_at = ? WHERE id = ?",
            (amount_cents, reference, utcnow(), existing["id"]),
        )
    else:
        db.execute(
            "INSERT INTO market_fees (seller_id, kind, period, amount_cents, status, provider, "
            "provider_ref, created_at, paid_at) VALUES (?, 'monthly', ?, ?, 'paid', 'stripe', ?, ?, ?)",
            (seller_id, period, amount_cents, reference, utcnow(), utcnow()),
        )
    db.execute(
        "UPDATE market_sellers SET fee_status = 'active', fee_paid_through = ?, updated_at = ? "
        "WHERE id = ?",
        (_period_end(period), utcnow(), seller_id),
    )


def _mark_monthly_unpaid(db, seller_id: int) -> None:
    db.execute(
        "UPDATE market_sellers SET fee_status = 'pending', updated_at = ? WHERE id = ?",
        (utcnow(), seller_id),
    )


@router.post("/webhook")
async def stripe_webhook(request: Request, db=Depends(get_db)) -> dict:
    if not stripe_webhook_configured():
        raise HTTPException(status_code=503, detail="Stripe webhooks are not configured.")
    payload = await request.body()
    signature = request.headers.get("stripe-signature", "")
    try:
        event = stripe.Webhook.construct_event(payload, signature, STRIPE_WEBHOOK_SECRET)
    except (ValueError, stripe.error.SignatureVerificationError) as error:
        logger.warning("Rejected Stripe webhook: %s", error)
        raise HTTPException(status_code=400, detail="Invalid Stripe signature.") from error

    # stripe.StripeObject uses attribute access, not dict.get(). Convert once so
    # the event handlers below stay plain dictionaries.
    recursive = getattr(event, "_to_dict_recursive", None)
    if callable(recursive):
        event = recursive()
    elif hasattr(event, "to_dict"):
        event = event.to_dict()
    event_type = event["type"]
    obj = event["data"]["object"]
    metadata = obj.get("metadata") or {}

    if event_type == "checkout.session.completed":
        if metadata.get("kind") == "donation":
            pledge_id = int(metadata.get("pledge_id") or 0)
            if pledge_id:
                db.execute(
                    "UPDATE pledges SET status = 'received', provider = 'stripe', "
                    "provider_session_id = ? WHERE id = ?",
                    (obj.get("id") or "", pledge_id),
                )
        elif metadata.get("kind") == "market_monthly":
            seller_id = int(metadata.get("seller_id") or 0)
            if seller_id:
                period = dt.date.today().strftime("%Y-%m")
                amount = int(obj.get("amount_total") or 0)
                if not MONTHLY_MIN_CENTS <= amount <= MONTHLY_MAX_CENTS:
                    seller = db.execute(
                        "SELECT monthly_amount_cents FROM market_sellers WHERE id = ?",
                        (seller_id,),
                    ).fetchone()
                    amount = int(seller["monthly_amount_cents"]) if seller else MONTHLY_MIN_CENTS
                    amount = max(MONTHLY_MIN_CENTS, min(MONTHLY_MAX_CENTS, amount))
                _mark_monthly_paid(db, seller_id, period, amount, obj.get("id") or "")
                db.execute(
                    "UPDATE market_sellers SET stripe_customer_id = ?, "
                    "stripe_subscription_id = ? WHERE id = ?",
                    (obj.get("customer") or "", obj.get("subscription") or "", seller_id),
                )
    elif event_type == "checkout.session.expired":
        if metadata.get("kind") == "donation":
            pledge_id = int(metadata.get("pledge_id") or 0)
            if pledge_id:
                db.execute(
                    "UPDATE pledges SET status = 'cancelled' WHERE id = ? AND status = 'pending'",
                    (pledge_id,),
                )
    elif event_type in ("invoice.paid", "invoice.payment_succeeded"):
        subscription_id = obj.get("subscription") or ""
        if subscription_id:
            seller = db.execute(
                "SELECT id FROM market_sellers WHERE stripe_subscription_id = ?",
                (subscription_id,),
            ).fetchone()
            if seller:
                started = int(obj.get("period_start") or time.time())
                period = dt.datetime.fromtimestamp(started, dt.timezone.utc).strftime("%Y-%m")
                amount = int(obj.get("amount_paid") or 0)
                _mark_monthly_paid(db, seller["id"], period, amount, obj.get("id") or "")
    elif event_type in ("invoice.payment_failed", "customer.subscription.deleted"):
        subscription_id = obj.get("subscription") or (obj.get("id") if event_type == "customer.subscription.deleted" else "")
        if subscription_id:
            seller = db.execute(
                "SELECT id FROM market_sellers WHERE stripe_subscription_id = ?",
                (subscription_id,),
            ).fetchone()
            if seller:
                _mark_monthly_unpaid(db, seller["id"])
                if event_type == "customer.subscription.deleted":
                    db.execute(
                        "UPDATE market_sellers SET stripe_subscription_id = '' WHERE id = ?",
                        (seller["id"],),
                    )

    db.commit()
    return {"received": True}
