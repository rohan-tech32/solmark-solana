# Solmark

Your Solana money, measured against the mark.

Solmark is a consumer personal finance and goal based saving app for Solana
users, built for the Solana and CoinGecko "Long Tail" Hackathon, Consumer Apps
track. It answers three questions without trading dashboard clutter:

1. What is my Solana wallet actually worth in my own currency, and how did it
   really perform?
2. How does my long tail token habit compare with simply holding gold,
   bitcoin, or SOL for the past year?
3. How do I move money into verified real assets on Solana and save toward a
   goal in one click?

Live URL: placeholder, to be filled in after deployment.

Data by CoinGecko API.

## What you can do

- Check any Solana wallet with no connection required. Paste an address, or
  open one of the live sample wallets (toly.sol loads automatically).
- See the total value in USD, IDR, EUR, SGD, GBP, MYR, or PHP, plus what the
  wallet gained or lost, from CoinGecko wallet data.
- See tokens grouped in plain words: Cash, Steadier assets, and Long tail,
  small and risky. Tokens in a thin pool under $10,000 are marked hard to sell.
- Run the Solmark Check: your actual long tail capital compared with the
  same money in physical gold (PAXG), bitcoin (cbBTC), and SOL over the past
  year, using real CoinGecko price history.
- Create savings goals with three mixes of assets (Steady, Balanced, Growth).
  See how each mix did over the past year on real prices. Put money into a
  goal with a live Jupiter trade into USDC, PAXG, cbBTC, SOL, or SPYx. Goal
  progress counts cash and steadier assets as one pot, shared across goals
  in list order, so no money is ever counted twice.
- Share a QR code or a payment link, also called a Blink. People can send
  0.1 SOL, 0.5 SOL, or their own amount to your goal.
- Read the built in How it works guide and FAQ, written in plain language
  for people who are new to crypto.

## Screens

![Solmark, Your wallet](screenshots/solmark-v18-overview-desktop.jpg)

![Solmark, Save for a goal](screenshots/solmark-v18-save-desktop.jpg)

![Solmark, Share a funding link](screenshots/solmark-v18-fund-desktop.jpg)

## Setup

Requirements: Node.js 20 or newer.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3220.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `COINGECKO_API_KEY` | CoinGecko API key. Server side only, never exposed to the browser. |
| `COINGECKO_API_PLAN` | `pro` (Analyst plan and above, default), `analyst` (alias for `pro`), or `demo`. `COINGECKO_PLAN` is also accepted as an alias variable name. |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Solana mainnet RPC. Defaults to the public endpoint. A dedicated RPC is recommended for production because the public endpoint rate limits. |
| `JUPITER_API_KEY` | Optional. Empty uses the keyless Jupiter lite API. Set it to use the keyed Jupiter API instead. |
| `COINGECKO_API_BASE_URL` | Test only override so local tests can run against a fixture server. Leave unset in production. |

Without a CoinGecko key the app still loads, and every data section shows a
clear error explaining what to set. Solmark never fabricates portfolio or
market numbers.

## How CoinGecko API Is Used

All CoinGecko calls happen server side in Next.js route handlers, with an
in memory TTL cache. The key is sent as `x-cg-pro-api-key` to
`pro-api.coingecko.com` for pro and analyst plans, or as `x-cg-demo-api-key`
to `api.coingecko.com` for demo plans.

| Endpoint | Used for |
| --- | --- |
| `GET /onchain/wallets/{address}/balances?networks=solana` | Wallet holdings, prices, values, and pool reserve data for the liquidity guard. Drives the buckets and holdings table. |
| `GET /onchain/wallets/{address}/pnl?networks=solana` | Realized and unrealized profit and loss, win and loss counts, top winner and loser, and long tail invested capital for the Solmark Check. |
| `GET /onchain/networks/solana/wallets/{address}/trades` | Recent trade count shown with the net result. |
| `GET /simple/price?ids=usd-coin,solana,bitcoin,pax-gold,sp500-xstock&vs_currencies=usd,idr,eur,jpy,gbp,sgd,aud,cad,chf,cny,hkd,krw,aed,sar,rub,inr,myr,php` | Live spot prices and the foreign exchange rates behind the 18 display currencies. |
| `GET /coins/bitcoin/market_chart?vs_currency=usd&days=365&interval=daily` | One year bitcoin history for the Solmark Check and strategy backtests. |
| `GET /coins/pax-gold/market_chart?vs_currency=usd&days=365&interval=daily` | One year physical gold history. |
| `GET /coins/solana/market_chart?vs_currency=usd&days=365&interval=daily` | One year SOL history. |

The three wallet endpoints are fetched in parallel with graceful degradation:
if profit and loss or trades are unavailable, balances still render and the
missing piece is labelled in plain language.

Response parsing is defensive. Field names differ between plan tiers and API
revisions, so the normalizers in `src/lib/normalize.ts` check several
plausible shapes and return null for anything missing. The UI says "Not
available" instead of guessing. Unit tests cover the normalizers:
`npm test`.

## How Solana Is Used

- Wallet Adapter: Phantom and Solflare are registered explicitly, and
  Backpack plus other wallet standard wallets are detected automatically.
  Connecting switches the view to your own wallet.
- Jupiter Swap V1: quotes and swap transactions are proxied server side
  (`/api/jupiter/quote`, `/api/jupiter/swap`) so an optional Jupiter API key
  stays private. Quotes use `restrictIntermediateTokens=true`. Swaps use
  `wrapAndUnwrapSol`, dynamic compute unit limits, and automatic priority
  fees. The signed versioned transaction is sent through the wallet adapter
  and confirmed, with a Solscan link.
- Liquidity guard: before quoting, Solmark checks the CoinGecko pool
  reserve for the source token and refuses to quote long tail tokens with
  under $10,000 of pool liquidity.
- Solana Pay: the Share a funding link view renders a scannable `solana:` QR code with
  amount, label, and goal message.
- Solana Actions and Blinks v2.2: `/actions.json` registers
  `/api/actions/**`. `GET /api/actions/fund` returns the action metadata with
  0.1 SOL, 0.5 SOL, and custom amount buttons. `POST /api/actions/fund`
  builds a real `SystemProgram.transfer` transaction with a fresh blockhash
  and returns it base64 serialized for the supporter's wallet to sign.

Verified mainnet assets (mint decimals checked against Solana mainnet RPC):

| Asset | Mint |
| --- | --- |
| USDC | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` |
| USDT | `Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB` |
| SOL | `So11111111111111111111111111111111111111112` |
| cbBTC | `cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij` |
| PAXG | `C6oFsE8nXRDThzrMEQ5SxaNFGKoyyfWDDVPw37JKvPTe` |
| SPYx | `XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W` |

## Known limits, stated honestly

- A CoinGecko Analyst plan key is required for live wallet balances, profit
  and loss, and benchmark prices. Without it the app shows actionable error
  states and no numbers.
- The live key path was verified against a local fixture server that imitates
  CoinGecko response shapes, plus unit tests. It should be rechecked once
  with the real key after deployment, because onchain wallet response shapes
  can vary by plan.
- SPYx has no full year of CoinGecko history yet. The Real Asset Growth
  backtest uses SOL in place of the SPYx leg and labels this in the UI.
- The public Solana RPC rate limits under load. Set
  `NEXT_PUBLIC_SOLANA_RPC_URL` to a dedicated endpoint for production.
- Goals are stored in the browser with localStorage. They do not sync across
  devices. Goal progress combines the amount you record as already saved with
  an allocation of the inspected wallet Cash plus Steadier assets pool,
  shared across goals in list order with no double counting. The allocation
  is a display model only. It does not move or lock any funds.
- Past performance in the Solmark Check and backtests does not predict
  future results. Nothing in Solmark is financial advice.

## Scripts

```bash
npm run dev     # local development on port 3220
npm run build   # production build
npm run start   # production server on port 3220
npm test        # normalizer and goal allocation unit tests
```

## Attribution

Market, wallet, and price data by CoinGecko API. Swap routing by Jupiter.

## Encoded assets

Token logos and screenshots are stored as base64 bundles in `data/` because this repository was first published through a text-only snapshot route. `scripts/decode-assets.mjs` runs automatically on `predev` and `prebuild`, restoring `public/tokens/` and `screenshots/` before Next.js builds, including on Vercel.
