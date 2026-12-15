# Solmark submit checklist

Deadline: 16 Dec 2026, 06:59 WIB (15 Dec 2026, 23:59 UTC). Consumer Apps track.
One project per track: Solmark is a different project from Long Tail Radar
(Analytics), and the listing FAQ allows several tracks with different
projects, winning once per track.

## Before submit

- [ ] Rohan previews the app and approves the final version.
- [ ] Rohan creates a public GitHub repo (suggested name: solmark-solana)
      and grants access, or pushes this repo himself.
- [ ] Rohan deploys on Vercel from the public repo.
- [ ] Rohan sets environment variables himself in Vercel Production:
      `COINGECKO_API_KEY` (his Analyst key, Secret type),
      `COINGECKO_API_PLAN=pro`, and ideally a dedicated
      `NEXT_PUBLIC_SOLANA_RPC_URL`. The key is never shared in chat.
- [ ] Redeploy after setting env vars, then send the production domain
      (not a deployment specific URL) for live verification.
- [ ] Verify live: sample wallet balances and profit and loss load, currency
      switch changes figures, Jupiter quote returns, Blink payload answers,
      no console errors at desktop and mobile widths.
- [ ] Update README live URL placeholder with the production domain.
- [ ] Record a demo video of at most 3 minutes: sample wallet, Solmark
      Check, goal plus See the price now, Share a funding link QR and payment link.
- [ ] Rohan submits himself on Superteam Earn, Consumer Apps track, with
      live link, public repo, video, CoinGecko and Solana explanations, and
      team X names. X drafts must fit 280 characters.
