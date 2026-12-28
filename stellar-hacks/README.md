# OrbitPay — pay-per-call APIs for AI agents, settled on Stellar

**What it does.** OrbitPay is a tiny payment gateway that lets an autonomous
AI agent buy API calls with Stellar micropayments instead of API keys,
accounts, or a card on file. The seller prices each call (0.5 XLM in the
demo); the agent pays on Stellar and the transaction hash *is* the receipt
and the credential.

**Who it is for.** Developers who want to sell API/data/tool access to agents,
and agent builders who need their agents to pay for services autonomously —
the "agents got wallets" track of Stellar in 2026 (x402 / MPP-style flows),
implemented natively on Stellar with Horizon verification.

## How it works

```
Agent                     Gateway                      Stellar (testnet)
  |  GET /api/insight        |                                |
  |------------------------->|                                |
  |  402 + invoice           |                                |
  |  {price, pay_to, memo}   |                                |
  |<-------------------------|                                |
  |  pay 0.5 XLM, memo=nonce |                                |
  |---------------------------------------------------------->|
  |  GET + X-Payment-Tx: hash, X-Payment-Memo: nonce          |
  |------------------------->|  verify on Horizon:            |
  |                          |  success? memo? amount? to?    |
  |                          |  hash not redeemed before?     |
  |  200 + resource          |                                |
  |<-------------------------|                                |
```

- **Invoice nonce in the memo** binds a payment to one specific quote, so a
  payment for one call cannot be passed off as payment for another.
- **Replay protection:** redeemed transaction hashes are persisted
  (`.redeemed.json`); presenting the same hash twice is rejected with 402.
- **Verification is trustless:** the gateway checks the transaction on
  Horizon (successful, memo match, native payment ≥ price to `pay_to`)
  rather than trusting the agent's claim.
- **Robust submission:** if Horizon submission times out, the client polls
  for the precomputed transaction hash before retrying, so a payment that
  landed is never double-sent.

## How to run

Requirements: Python 3.10+, internet access (Stellar testnet + friendbot).
No secrets or environment variables needed; the demo creates fresh testnet
wallets locally and funds them with free friendbot test XLM.

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python demo.py
```

That one command runs the whole flow end to end and prints the evidence:
both account IDs, the 402 invoice, the payment transaction hash with an
explorer link, the 200 response, and a replay attempt being rejected.

Offline unit tests (invoice shape, nonce uniqueness, replay guard):

```bash
.venv/bin/python tests/test_gateway.py
```

## Testnet evidence (real transactions, verify them yourself)

Run on 2026-12-28 against Stellar testnet:

| Item | Value |
|---|---|
| Seller (API) account | `GDC2UBAEZ237MZYCYPCWURVX44ZNCPRK6TR3HYDFW4WEUBA5UHF4PJ2N` |
| Agent (buyer) account | `GDGUKAR72HB72HZ7VHQRUODYVQSAQXLUVAVVK6B5J5JORFLK4HXAIZ6T` |
| Payment transaction | [`4bcea172bd8eb781e700ece3f5188414a04280ff5e120f24b6d148fe9126a11a`](https://stellar.expert/explorer/testnet/tx/4bcea172bd8eb781e700ece3f5188414a04280ff5e120f24b6d148fe9126a11a) |
| Amount / memo | 0.5 XLM, memo `orbit-0901be611f85` |
| Result | Gateway returned 200 after Horizon verification; replay of the same hash rejected (402). Seller balance 10000 → 10000.5 XLM. |

Account explorers:
[seller](https://stellar.expert/explorer/testnet/account/GDC2UBAEZ237MZYCYPCWURVX44ZNCPRK6TR3HYDFW4WEUBA5UHF4PJ2N) ·
[agent](https://stellar.expert/explorer/testnet/account/GDGUKAR72HB72HZ7VHQRUODYVQSAQXLUVAVVK6B5J5JORFLK4HXAIZ6T)

## Project layout

```
demo.py                  one-command end-to-end demo
orbitpay/
  stellar_ops.py         wallets, friendbot funding, payment, Horizon verification
  gateway.py             402 invoice gateway + replay guard (stdlib HTTP)
  agent.py               buyer agent: reads invoice, pays, retries with proof
tests/test_gateway.py    offline unit tests
```

## Honest status / limitations

- Demo runs on **testnet** with native XLM. The same code path works on
  mainnet by swapping the Horizon URL and network passphrase; stablecoin
  (USDC) pricing would need a trustline + asset parameter, which is the
  obvious next step.
- The gateway is a reference implementation: single-process, file-backed
  replay store, one priced endpoint. Production use would add per-endpoint
  pricing, invoice expiry, and a database.
- Secret keys for the demo wallets are generated locally into `.wallets/`
  (gitignored, chmod 600) and never leave the machine. They hold only
  worthless testnet XLM.

## Why Stellar fits

Agent micropayments need ~5-second finality, sub-cent fees, and a memo
field to bind payments to quotes — all native to Stellar. No card network,
no API-key provisioning, no human in the loop: an agent with a wallet can
discover a price, pay it, and prove payment with one hash.
