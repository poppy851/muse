"""Offline unit tests for invoice issuance and replay protection.

Run: python -m pytest tests/ -q   (or: python tests/test_gateway.py)
Network verification itself is exercised live by demo.py on testnet.
"""
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).parent.parent))

from orbitpay.gateway import PRICE_XLM, GatewayState

PAY_TO = "GDC2UBAEZ237MZYCYPCWURVX44ZNCPRK6TR3HYDFW4WEUBA5UHF4PJ2N"


def make_state(tmp):
    return GatewayState(PAY_TO, Path(tmp) / "redeemed.json")


def test_invoice_shape():
    with tempfile.TemporaryDirectory() as tmp:
        inv = make_state(tmp).issue_invoice()
        assert inv["error"] == "payment_required"
        assert inv["price_xlm"] == PRICE_XLM
        assert inv["pay_to"] == PAY_TO
        assert inv["memo"].startswith("orbit-")
        assert inv["network"] == "stellar-testnet"


def test_invoice_nonce_unique():
    with tempfile.TemporaryDirectory() as tmp:
        state = make_state(tmp)
        assert state.issue_invoice()["memo"] != state.issue_invoice()["memo"]


def test_redeem_then_replay_rejected():
    with tempfile.TemporaryDirectory() as tmp:
        state = make_state(tmp)
        with patch("orbitpay.gateway.verify_payment",
                   return_value=(True, "payment verified")):
            ok, _ = state.redeem("abc123", "orbit-x")
            assert ok
            ok, reason = state.redeem("abc123", "orbit-x")
            assert not ok and "replay" in reason
        # redeemed set persists across restarts
        state2 = make_state(tmp)
        assert "abc123" in state2.redeemed


def test_invalid_payment_not_redeemed():
    with tempfile.TemporaryDirectory() as tmp:
        state = make_state(tmp)
        with patch("orbitpay.gateway.verify_payment",
                   return_value=(False, "memo mismatch")):
            ok, reason = state.redeem("badtx", "orbit-y")
            assert not ok and reason == "memo mismatch"
        assert "badtx" not in state.redeemed


if __name__ == "__main__":
    test_invoice_shape()
    test_invoice_nonce_unique()
    test_redeem_then_replay_rejected()
    test_invalid_payment_not_redeemed()
    print("all tests passed")
