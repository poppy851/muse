"""The buyer side: an autonomous agent that pays per API call on Stellar.

The agent holds its own Stellar testnet wallet, reads the 402 invoice,
pays it (memo = invoice nonce), and retries with the transaction hash.
No human, no API key, no card.
"""
from __future__ import annotations

import json
import urllib.error
import urllib.request

from stellar_sdk import Server

from .stellar_ops import HORIZON_TESTNET, Wallet, send_payment


def _get(url: str, headers: dict | None = None) -> tuple[int, dict]:
    req = urllib.request.Request(url, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode())


def call_paid_api(base_url: str, wallet: Wallet) -> dict:
    """Call /api/insight, paying the 402 invoice on Stellar testnet if asked.

    Returns a dict describing each step so demos/tests can show the evidence.
    """
    server = Server(HORIZON_TESTNET)
    status, body = _get(f"{base_url}/api/insight")
    steps = [{"step": "initial_request", "status": status, "body": body}]
    if status != 402:
        return {"ok": status == 200, "steps": steps, "result": body}

    invoice = body
    tx_hash = send_payment(
        server, wallet,
        destination=invoice["pay_to"],
        amount_xlm=invoice["price_xlm"],
        memo_text=invoice["memo"],
    )
    steps.append({"step": "paid_on_stellar_testnet", "tx_hash": tx_hash,
                  "memo": invoice["memo"], "amount_xlm": invoice["price_xlm"],
                  "pay_to": invoice["pay_to"]})

    status, body = _get(f"{base_url}/api/insight", headers={
        "X-Payment-Tx": tx_hash, "X-Payment-Memo": invoice["memo"]})
    steps.append({"step": "retry_with_payment_proof", "status": status, "body": body})
    return {"ok": status == 200, "steps": steps, "result": body, "tx_hash": tx_hash}
