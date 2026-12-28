"""Stellar testnet helpers: account creation, friendbot funding, payments, verification.

Everything here targets the public Stellar *testnet* (Horizon testnet).
No mainnet funds are ever touched. Secret keys stay in local files that are
gitignored; only public keys and transaction hashes are ever printed/shared.
"""
from __future__ import annotations

import json
import urllib.request
from dataclasses import dataclass
from pathlib import Path

from stellar_sdk import Asset, Keypair, Network, Server, TransactionBuilder

HORIZON_TESTNET = "https://horizon-testnet.stellar.org"
FRIENDBOT = "https://friendbot.stellar.org"
EXPLORER_TX = "https://stellar.expert/explorer/testnet/tx/{hash}"
EXPLORER_ACCOUNT = "https://stellar.expert/explorer/testnet/account/{account}"


@dataclass
class Wallet:
    name: str
    keypair: Keypair

    @property
    def public_key(self) -> str:
        return self.keypair.public_key


def load_or_create_wallet(path: Path, name: str) -> Wallet:
    """Load a testnet wallet from a local JSON file, creating it if absent."""
    if path.exists():
        data = json.loads(path.read_text())
        return Wallet(name=name, keypair=Keypair.from_secret(data["secret"]))
    kp = Keypair.random()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"name": name, "public_key": kp.public_key,
                                "secret": kp.secret}, indent=2))
    path.chmod(0o600)
    return Wallet(name=name, keypair=kp)


def fund_with_friendbot(public_key: str) -> dict:
    """Ask friendbot to create + fund a testnet account (free test XLM)."""
    url = f"{FRIENDBOT}/?addr={public_key}"
    req = urllib.request.Request(url, headers={"User-Agent": "orbitpay-demo/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode())


def account_exists(server: Server, public_key: str) -> bool:
    try:
        server.accounts().account_id(public_key).call()
        return True
    except Exception:
        return False


def ensure_funded(server: Server, wallet: Wallet) -> None:
    if not account_exists(server, wallet.public_key):
        fund_with_friendbot(wallet.public_key)


def xlm_balance(server: Server, public_key: str) -> str:
    acct = server.accounts().account_id(public_key).call()
    for bal in acct["balances"]:
        if bal["asset_type"] == "native":
            return bal["balance"]
    return "0"


def send_payment(server: Server, source: Wallet, destination: str,
                 amount_xlm: str, memo_text: str) -> str:
    """Submit a native XLM payment with a text memo. Returns the tx hash."""
    source_account = server.load_account(source.public_key)
    tx = (
        TransactionBuilder(
            source_account=source_account,
            network_passphrase=Network.TESTNET_NETWORK_PASSPHRASE,
            base_fee=100,
        )
        .append_payment_op(destination=destination, amount=amount_xlm,
                           asset=Asset.native())
        .add_text_memo(memo_text)
        .set_timeout(60)
        .build()
    )
    tx.sign(source.keypair)
    tx_hash = tx.hash().hex()
    # Horizon submission can time out even when the transaction lands, so on
    # a connection error we poll for the precomputed hash before retrying.
    import time
    for attempt in range(3):
        try:
            result = server.submit_transaction(tx)
            return result["hash"]
        except Exception:
            for _ in range(6):
                time.sleep(5)
                try:
                    found = server.transactions().transaction(tx_hash).call()
                    if found.get("successful"):
                        return tx_hash
                except Exception:
                    pass
            if attempt == 2:
                raise
    return tx_hash


def verify_payment(server: Server, tx_hash: str, expected_destination: str,
                   expected_amount_xlm: str, expected_memo: str) -> tuple[bool, str]:
    """Verify on Horizon that tx_hash is a successful payment matching the quote.

    Checks: transaction succeeded, memo equals the invoice nonce, and at least
    one payment operation sends >= expected_amount_xlm native XLM to the
    expected destination. Returns (ok, reason).
    """
    try:
        tx = server.transactions().transaction(tx_hash).call()
    except Exception as exc:  # not found / horizon error
        return False, f"transaction not found on Horizon: {exc}"
    if not tx.get("successful"):
        return False, "transaction was not successful"
    if tx.get("memo_type") != "text" or tx.get("memo") != expected_memo:
        return False, f"memo mismatch: got {tx.get('memo')!r}, want {expected_memo!r}"
    ops = server.operations().for_transaction(tx_hash).call()
    for op in ops["_embedded"]["records"]:
        if op.get("type") != "payment" or op.get("asset_type") != "native":
            continue
        if op.get("to") != expected_destination:
            continue
        if float(op.get("amount", "0")) >= float(expected_amount_xlm):
            return True, "payment verified"
    return False, "no matching payment operation to destination for amount"
