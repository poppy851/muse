#!/usr/bin/env python3
"""One-command OrbitPay demo on Stellar testnet.

    python demo.py

What it does, end to end, with real testnet transactions:
  1. Creates (or loads) two local testnet wallets: the API seller and the
     buying agent. Secret keys live in .wallets/ (gitignored, chmod 600).
  2. Funds both via friendbot (free test XLM) if they are new.
  3. Starts the pay-per-call gateway locally.
  4. The agent calls the API, gets HTTP 402 + invoice, pays 0.5 XLM on
     Stellar testnet with the invoice memo, retries with the tx hash.
  5. The gateway verifies the payment on Horizon and serves the resource.
  6. The agent tries to replay the same tx hash and is rejected.

Prints public keys and transaction hashes (with explorer links) as evidence.
"""
from __future__ import annotations

import json
import sys
import threading
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from stellar_sdk import Server

from orbitpay.agent import call_paid_api
from orbitpay.gateway import serve
from orbitpay.stellar_ops import (
    EXPLORER_ACCOUNT, EXPLORER_TX, HORIZON_TESTNET,
    ensure_funded, load_or_create_wallet, xlm_balance,
)

ROOT = Path(__file__).parent
WALLETS = ROOT / ".wallets"


def main() -> int:
    server = Server(HORIZON_TESTNET)
    seller = load_or_create_wallet(WALLETS / "seller.json", "seller")
    agent = load_or_create_wallet(WALLETS / "agent.json", "agent")
    print(f"Seller (API) account : {seller.public_key}")
    print(f"  {EXPLORER_ACCOUNT.format(account=seller.public_key)}")
    print(f"Agent (buyer) account: {agent.public_key}")
    print(f"  {EXPLORER_ACCOUNT.format(account=agent.public_key)}")

    print("Funding via friendbot if needed (free testnet XLM)...")
    ensure_funded(server, seller)
    ensure_funded(server, agent)
    print(f"Balances: seller={xlm_balance(server, seller.public_key)} XLM, "
          f"agent={xlm_balance(server, agent.public_key)} XLM")

    httpd = serve(seller.public_key, ROOT / ".redeemed.json")
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    base = f"http://127.0.0.1:{port}"
    print(f"Gateway listening on {base} (price: 0.5 XLM/call, stellar-testnet)")

    outcome = call_paid_api(base, agent)
    for step in outcome["steps"]:
        print(json.dumps(step, indent=2))
    if not outcome["ok"]:
        print("DEMO FAILED")
        return 1
    tx = outcome["tx_hash"]
    print(f"Payment tx: {tx}")
    print(f"  {EXPLORER_TX.format(hash=tx)}")

    # Replay protection: same hash again must be rejected.
    memo = outcome["steps"][1]["memo"]
    req = urllib.request.Request(
        f"{base}/api/insight",
        headers={"X-Payment-Tx": tx, "X-Payment-Memo": memo})
    try:
        urllib.request.urlopen(req, timeout=30)
        print("REPLAY NOT REJECTED - BUG")
        return 1
    except urllib.error.HTTPError as e:
        print(f"Replay attempt correctly rejected: HTTP {e.code} "
              f"{json.loads(e.read().decode())}")

    print(f"Balances after: seller={xlm_balance(server, seller.public_key)} XLM, "
          f"agent={xlm_balance(server, agent.public_key)} XLM")
    print("DEMO OK: agent paid per call on Stellar testnet, gateway verified "
          "on Horizon, replay rejected.")
    httpd.shutdown()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
