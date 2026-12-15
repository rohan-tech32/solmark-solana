# Submission draft. Solmark (Consumer Apps)

Paste ready English text for the Superteam Earn form. Fill the live link,
repo link and video link after deployment and recording. Do not paste any
API key anywhere in the form.

**Project name:** Solmark

**Tagline:** Is your Solana money beating gold? Solmark shows what your
wallet is worth in your own currency, how it really performed, and how your
small token habit compares with simply holding gold, bitcoin or SOL.

**Live app:** [paste production domain after deployment]
**GitHub repo:** [paste public repo link]
**Demo video (3 minutes or less):** [paste YouTube, Loom or X link]

**Description:**
Most Solana users cannot answer a simple question. What is my wallet worth,
and did my small token trades actually beat just holding gold? Solmark
answers it in plain language. Paste any Solana wallet address, or connect
your own wallet. No connection is required to look. Solmark shows the total
value in 18 currencies including rupiah, yen and euro, with real profit and loss from
CoinGecko wallet data. Holdings sit in three plain buckets. Cash.
Steadier assets. Long tail, small and risky. Small tokens with thin trading pools are flagged as
hard to sell before they surprise you. The Solmark Check takes the capital
you put into long tail tokens and compares it with the same money in
physical gold, bitcoin and SOL over the past year, using real CoinGecko
price history. Then it helps you act. Create a savings goal, see how a
simple mix did over the past year on real prices, and fund the goal with
a live Jupiter trade into
USDC, gold, bitcoin, SOL or a tokenized S and P 500 fund. Goal progress is
counted honestly from one pool, so the same money is never counted twice.
Friends can fund your goal through a QR code to get paid in SOL or a
payment link, also called a Blink, with one tap. A built in How it works guide and FAQ explain every idea
in plain language for people who are new to crypto. Every number comes from
live data. When a number is not
available, Solmark says so. It never makes one up.

**How the CoinGecko API is used:** CoinGecko is the market and wallet data
source, called only on the server so the key never reaches the browser. The
onchain wallet balances endpoint supplies holdings, prices, values and pool
reserve data behind the three buckets and the hard to sell flag. The onchain
wallet profit and loss endpoint supplies realized and unrealized profit,
win and loss counts, top winner and loser, and the long tail capital behind
the Solmark Check. The wallet trades endpoint adds the recent trade count.
The simple price endpoint supplies spot prices and the exchange rates for
18 display currencies. One year daily market charts for bitcoin, gold
and SOL power the Solmark Check comparison and the goal mix past year
checks.
Responses are parsed defensively against the documented shapes, and missing
fields are shown as not available instead of guessed.

**How Solana is used:** Wallet Adapter connects Phantom, Solflare, Backpack
and other wallet standard wallets. Jupiter Swap quotes and builds real swap
transactions, proxied on the server, signed by the user wallet and confirmed
on mainnet with a Solscan link. A liquidity guard refuses to quote long tail
tokens whose pool holds under $10,000. Solana Pay renders a scannable QR
code that funds a goal. Solana Actions and Blinks v2.2 expose a fund action
with 0.1 SOL, 0.5 SOL and custom amount buttons, building a real transfer
transaction for the supporter wallet to sign. Asset mints and decimals were
verified against Solana mainnet.

**Built during the hackathon:** New product written from scratch during the
1 to 15 December 2026 window (Next.js, React, TypeScript and Tailwind).
Unit tests cover the data parsing and goal allocation. The app was audited
on desktop and mobile widths against labelled test data before deployment,
and live numbers are verified again after deployment before submission.

**Team:** rohan. X: @VoTanjirou
