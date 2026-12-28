# DoraHacks submission draft — Stellar Hacks: Full Orbit

> Internal draft for the submission form. Not part of the judged repo content.
> Deadline: 2026-12-29 20:00 UTC = 2026-12-30 04:00 Beijing.
> Prize pool $10,000 in XLM, top 10 paid (3000/2000/1250/1000/750/400×5).
> Requirements: public open-source repo + README, runs on Stellar
> testnet/mainnet with tx hashes, clear run instructions. Video optional.
> Judging: Working product 30, Innovation 25, Market fit 25, Code quality 20.

## Project name
OrbitPay — pay-per-call APIs for AI agents, settled on Stellar

## One-liner
An x402-style payment gateway where an autonomous agent buys API calls with
Stellar micropayments: 402 invoice → pay on Stellar with memo nonce →
retry with tx hash → gateway verifies on Horizon and serves. No API keys,
no accounts, no card on file.

## Description (paste-ready)
Agents got wallets in 2026, but most APIs still want a human with a credit
card and an API key. OrbitPay removes the human: the seller prices each call
in XLM, the buying agent pays the invoice on Stellar (memo = invoice nonce),
and presents the transaction hash as proof. The gateway verifies the payment
trustlessly on Horizon — successful, memo match, amount, destination — and
rejects replayed hashes. The demo runs end to end on Stellar testnet with
one command and real transactions.

## Evidence
- Payment tx (testnet): 4bcea172bd8eb781e700ece3f5188414a04280ff5e120f24b6d148fe9126a11a
  https://stellar.expert/explorer/testnet/tx/4bcea172bd8eb781e700ece3f5188414a04280ff5e120f24b6d148fe9126a11a
- Seller account: GDC2UBAEZ237MZYCYPCWURVX44ZNCPRK6TR3HYDFW4WEUBA5UHF4PJ2N
- Agent account: GDGUKAR72HB72HZ7VHQRUODYVQSAQXLUVAVVK6B5J5JORFLK4HXAIZ6T

## Remaining steps before submitting
1. Publish this folder to a public GitHub repo (poppy851) — needs repo
   creation/push route; do not include .wallets/, .redeemed.json, .venv/.
2. Register on DoraHacks + join Stellar Hacks: Full Orbit + create BUIDL
   with repo link and the description above. Registration may require
   email/GitHub OAuth sign-in by the account holder.
3. Optional: 1–2 min demo video (screen-record `demo.py` output). Not required.
4. If it wins: prize paid in XLM; claiming/wallet binding only after owner
   confirmation.
