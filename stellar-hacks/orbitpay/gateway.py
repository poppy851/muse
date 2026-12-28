"""OrbitPay gateway: a pay-per-call API for AI agents, settled on Stellar.

Flow (x402-inspired, Stellar-native):
  1. Agent GETs /api/insight without payment  -> 402 + invoice
     {price_xlm, pay_to, memo (nonce), network: "stellar-testnet"}
  2. Agent pays that invoice on Stellar testnet (memo = nonce).
  3. Agent retries with header  X-Payment-Tx: <tx_hash>
  4. Gateway verifies the payment on Horizon (destination, amount, memo,
     success) and that the hash has not been redeemed before (replay guard),
     then serves the resource.

No API keys, no accounts, no card on file: the Stellar transaction *is* the
credential. That is the point for autonomous agents.
"""
from __future__ import annotations

import json
import secrets
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from stellar_sdk import Server

from .stellar_ops import HORIZON_TESTNET, verify_payment

PRICE_XLM = "0.5"  # price per API call, in (testnet) XLM


class GatewayState:
    def __init__(self, pay_to: str, redeemed_path: Path):
        self.pay_to = pay_to
        self.server = Server(HORIZON_TESTNET)
        self.redeemed_path = redeemed_path
        self.lock = threading.Lock()
        self.redeemed: set[str] = set()
        if redeemed_path.exists():
            self.redeemed = set(json.loads(redeemed_path.read_text()))

    def issue_invoice(self) -> dict:
        return {
            "error": "payment_required",
            "price_xlm": PRICE_XLM,
            "pay_to": self.pay_to,
            "memo": "orbit-" + secrets.token_hex(6),
            "network": "stellar-testnet",
            "how": "Pay price_xlm to pay_to with memo, then retry with header X-Payment-Tx: <tx_hash>",
        }

    def redeem(self, tx_hash: str, memo: str) -> tuple[bool, str]:
        with self.lock:
            if tx_hash in self.redeemed:
                return False, "transaction already redeemed (replay rejected)"
            ok, reason = verify_payment(
                self.server, tx_hash, self.pay_to, PRICE_XLM, memo)
            if not ok:
                return False, reason
            self.redeemed.add(tx_hash)
            self.redeemed_path.parent.mkdir(parents=True, exist_ok=True)
            self.redeemed_path.write_text(json.dumps(sorted(self.redeemed), indent=2))
            return True, reason


def make_handler(state: GatewayState):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):  # keep demo output clean
            pass

        def _json(self, code: int, payload: dict):
            body = json.dumps(payload, indent=2).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path == "/health":
                return self._json(200, {"ok": True, "pay_to": state.pay_to,
                                        "price_xlm": PRICE_XLM,
                                        "network": "stellar-testnet"})
            if self.path != "/api/insight":
                return self._json(404, {"error": "not_found"})
            tx_hash = self.headers.get("X-Payment-Tx")
            memo = self.headers.get("X-Payment-Memo")
            if not tx_hash or not memo:
                return self._json(402, state.issue_invoice())
            ok, reason = state.redeem(tx_hash.strip(), memo.strip())
            if not ok:
                return self._json(402, {"error": "payment_invalid", "reason": reason})
            return self._json(200, {
                "insight": "Agent micropayments settle in ~5s on Stellar for a "
                           "fraction of a cent in fees; the tx hash is the receipt.",
                "paid_with_tx": tx_hash.strip(),
                "price_xlm": PRICE_XLM,
            })

    return Handler


def serve(pay_to: str, redeemed_path: Path, host: str = "127.0.0.1",
          port: int = 0) -> ThreadingHTTPServer:
    state = GatewayState(pay_to, redeemed_path)
    httpd = ThreadingHTTPServer((host, port), make_handler(state))
    return httpd
