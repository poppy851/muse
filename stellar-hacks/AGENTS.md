# AGENTS.md

To run this project (Stellar testnet demo, no secrets needed):

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python demo.py
```

Expected: prints seller/agent testnet accounts, a 402 invoice, a real
testnet payment transaction hash with explorer link, a 200 response after
Horizon verification, and a replay attempt rejected with 402. Ends with
"DEMO OK". Offline tests: `.venv/bin/python tests/test_gateway.py`.
