"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, VersionedTransaction } from "@solana/web3.js";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  Copy,
  Link2,
  MousePointerClick,
  PiggyBank,
  Plus,
  Search,
  ShieldAlert,
  Target,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  ASSETS,
  BUCKET_LABELS,
  CURRENCIES,
  SAMPLE_WALLETS,
  STRATEGIES,
  TARGET_ASSETS,
  type Bucket,
  type CurrencyCode,
} from "@/lib/assets";
import { convert, formatAmount, formatConvertedMoney, formatMoney, formatPct, formatSignedMoney, shortAddress } from "@/lib/format";
import { allocateGoals } from "@/lib/goals";
import type { BenchmarkResponse, Goal, Holding, WalletResponse } from "@/lib/types";
import LineChart from "./LineChart";
import CryptoIcon from "./CryptoIcon";

const WalletMultiButton = dynamic(
  async () => (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
  {
    ssr: false,
    // Identical pill placeholder so the nav top right never shows a missing
    // button or shifts layout while the wallet chunk loads.
    loading: () => (
      <button type="button" className="wallet-adapter-button" aria-label="Select Wallet">
        Select Wallet
      </button>
    ),
  },
);

type View = "overview" | "save" | "fund";

interface TokenOption {
  mint: string;
  symbol: string;
  name: string;
  decimals: number | null;
  lowLiquidity: boolean;
  balance: number | null;
  imageUrl: string | null;
}

const GOALS_KEY = "solmark.goals.v1";
// Pre rename storage keys, read once so saved goals survive the rename.
const LEGACY_PREFIX = "baseline.";
const STARTER_GOALS: Goal[] = [
  {
    id: "starter-emergency",
    name: "Emergency Reserve",
    target: 5000,
    currency: "USD",
    strategyId: "steady",
    allocatedUsd: 0,
    createdAt: "2026-12-15",
  },
  {
    id: "starter-hardware",
    name: "Hardware Upgrade",
    target: 1500,
    currency: "USD",
    strategyId: "balanced",
    allocatedUsd: 0,
    createdAt: "2026-12-15",
  },
];

// Living starfield: individual stars, each twinkling on its own rhythm.
// Positions are deterministic so server and client render the same sky.
const STAR_COLORS = ["#ffffff", "#cfc9f2", "#9d7bff", "#5df2b8", "#ffd166"];
const STARS = (() => {
  let seed = 20261216;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  return Array.from({ length: 110 }, (_, i) => {
    const bright = i % 9 === 0;
    return {
      left: rand() * 100,
      top: rand() * 100,
      size: bright ? 3 + rand() * 1.6 : 1.2 + rand() * 1.8,
      color: STAR_COLORS[Math.floor(rand() * STAR_COLORS.length)],
      duration: 1.6 + rand() * 3.4,
      delay: -rand() * 5,
      bright,
      near: i % 2 === 0,
    };
  });
})();

function Starfield() {
  return (
    <div className="starfield" aria-hidden="true" data-testid="starfield">
      {(["far", "near"] as const).map((layer) => (
        <div key={layer} className={`starfield-layer starfield-${layer}`}>
          {STARS.filter((s) => (layer === "near") === s.near).map((s, i) => (
            <span
              key={i}
              className={s.bright ? "star star-bright" : "star"}
              style={{
                left: `${s.left}%`,
                top: `${s.top}%`,
                width: s.size,
                height: s.size,
                background: s.color,
                color: s.color,
                animationDuration: `${s.duration}s`,
                animationDelay: `${s.delay}s`,
              }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function Logo() {
  return (
    <span className="app-logo inline-flex items-center gap-2.5">
      <svg width="38" height="38" viewBox="0 0 64 64" aria-hidden="true" className="logo-mark shrink-0" data-testid="solmark-logo">
        <defs>
          <linearGradient id="solmark-logo-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#2a1e6e" />
            <stop offset="1" stopColor="#6d4aff" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#solmark-logo-g)" />
        <line x1="9" y1="39" x2="55" y2="39" stroke="#f5b84a" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 5" />
        <path d="M45 19 C42 13.5 35 11 29 13 C22 15.5 20 22 24 26.5 C28 31 38 32.5 42 37 C46 41.5 44 49 38 52 C32 55 22 53 18.5 46.5" fill="none" stroke="#ffffff" strokeWidth="6.5" strokeLinecap="round" />
        <path className="logo-shine" d="M45 19 C42 13.5 35 11 29 13 C22 15.5 20 22 24 26.5 C28 31 38 32.5 42 37 C46 41.5 44 49 38 52 C32 55 22 53 18.5 46.5" fill="none" stroke="#ffe9a8" strokeWidth="6.5" strokeLinecap="round" strokeDasharray="14 130" />
        <circle className="logo-dot" data-testid="logo-dot" cx="45" cy="19" r="5" fill="#14f195" stroke="#241a52" strokeWidth="1.6" />
      </svg>
      <span className="app-wordmark text-[21px] font-extrabold tracking-tight">Solmark</span>
    </span>
  );
}

function TokenDisc({ holding }: { holding: Holding }) {
  return <CryptoIcon symbol={holding.symbol} mint={holding.mint} imageUrl={holding.imageUrl} size={46} />;
}

/** Counts toward the latest value so hero numbers feel alive on load and on
 *  currency switch. Instant when the user prefers reduced motion. */
function useCountUp(value: number, durationMs = 900): number {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  useEffect(() => {
    const from = fromRef.current;
    if (from === value) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      fromRef.current = value;
      setDisplay(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from + (value - from) * eased;
      setDisplay(current);
      fromRef.current = current;
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs]);
  return display;
}

function ErrorCard({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) {
  return (
    <div className="card rise-in p-6" role="alert">
      <div className="flex items-start gap-3">
        <span className="icon-chip icon-chip-gold mt-0.5" style={{ color: "#ffd166" }}>
          <ShieldAlert size={17} strokeWidth={2} />
        </span>
        <div>
          <h3 className="font-semibold">{title}</h3>
          <p className="mt-1 max-w-xl text-sm leading-6" style={{ color: "#b6b0dc" }}>
            {message}
          </p>
          <p className="mt-2 text-sm leading-6" style={{ color: "#b6b0dc" }}>
            Solmark never makes up numbers. When the data comes back, the real numbers appear here. You can also pick a sample wallet above.
          </p>
          {onRetry && (
            <button type="button" className="btn-primary mt-4 px-6 py-3 text-sm font-extrabold" onClick={onRetry}>
              Try again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function LoadingCard({ label }: { label: string }) {
  return (
    <div className="card p-6" aria-live="polite">
      <div className="flex items-center gap-2 text-sm font-medium">
        <span className="pulse-dot inline-block h-2 w-2 rounded-full" style={{ background: "#2ee6a8" }} />
        {label}
      </div>
      <div className="mt-5 space-y-3">
        {[92, 68, 80].map((w) => (
          <div key={w} className="h-3 rounded" style={{ width: `${w}%`, background: "rgba(255,255,255,0.10)" }} />
        ))}
      </div>
    </div>
  );
}

export default function SolmarkApp() {
  const { publicKey, connected, sendTransaction } = useWallet();
  const { connection } = useConnection();
  const [view, setView] = useState<View>("overview");
  const [currency, setCurrency] = useState<CurrencyCode>("USD");
  const [address, setAddress] = useState<string>(SAMPLE_WALLETS[0].address);
  const [addressInput, setAddressInput] = useState("");
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [walletLoading, setWalletLoading] = useState(true);
  const [benchmark, setBenchmark] = useState<BenchmarkResponse | null>(null);
  const [benchmarkError, setBenchmarkError] = useState<string | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [goalsLoaded, setGoalsLoaded] = useState(false);
  const [swapSourceMint, setSwapSourceMint] = useState<string>(ASSETS.SOL.mint);
  const requestSeq = useRef(0);

  const fxRates = benchmark?.fxRates ?? null;
  const money = useCallback(
    (usd: number | null) => formatMoney(usd, currency, fxRates),
    [currency, fxRates],
  );
  const signedMoney = useCallback(
    (usd: number | null) => formatSignedMoney(usd, currency, fxRates),
    [currency, fxRates],
  );

  const loadWallet = useCallback(async (addr: string) => {
    const seq = ++requestSeq.current;
    setWalletLoading(true);
    setWalletError(null);
    try {
      const res = await fetch(`/api/wallet?address=${encodeURIComponent(addr)}`);
      const data = (await res.json()) as WalletResponse & { error?: string };
      if (seq !== requestSeq.current) return;
      if (!res.ok) throw new Error(data.error || "We could not load that wallet. Check the address, then tap Check wallet again.");
      setWallet(data);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setWallet(null);
      setWalletError(err instanceof Error ? err.message : "We could not load that wallet. Check the address, then tap Check wallet again.");
    } finally {
      if (seq === requestSeq.current) setWalletLoading(false);
    }
  }, []);

  const loadBenchmark = useCallback(async () => {
    try {
      const res = await fetch("/api/benchmark");
      const data = (await res.json()) as BenchmarkResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "Gold, bitcoin, and SOL prices did not load. Tap Try again.");
      setBenchmark(data);
      setBenchmarkError(null);
    } catch (err) {
      setBenchmarkError(err instanceof Error ? err.message : "Gold, bitcoin, and SOL prices did not load. Tap Try again.");
    }
  }, []);

  useEffect(() => {
    void loadWallet(SAMPLE_WALLETS[0].address);
    void loadBenchmark();
  }, [loadWallet, loadBenchmark]);

  useEffect(() => {
    try {
      const savedCurrency = window.localStorage.getItem("solmark.currency.v1") ?? window.localStorage.getItem(`${LEGACY_PREFIX}currency.v1`);
      if (savedCurrency && CURRENCIES.some((c) => c.code === savedCurrency)) {
        setCurrency(savedCurrency as CurrencyCode);
      }
      const raw = window.localStorage.getItem(GOALS_KEY) ?? window.localStorage.getItem(`${LEGACY_PREFIX}goals.v1`);
      setGoals(raw ? (JSON.parse(raw) as Goal[]) : STARTER_GOALS);
    } catch {
      setGoals(STARTER_GOALS);
    }
    setGoalsLoaded(true);
  }, []);

  useEffect(() => {
    if (goalsLoaded) window.localStorage.setItem(GOALS_KEY, JSON.stringify(goals));
  }, [goals, goalsLoaded]);

  useEffect(() => {
    if (goalsLoaded) window.localStorage.setItem("solmark.currency.v1", currency);
  }, [currency, goalsLoaded]);

  useEffect(() => {
    if (connected && publicKey) {
      const addr = publicKey.toBase58();
      setAddress((prev) => {
        if (prev !== addr) void loadWallet(addr);
        return addr;
      });
    }
  }, [connected, publicKey, loadWallet]);

  function inspect(addr: string) {
    const trimmed = addr.trim();
    if (!trimmed) return;
    setAddress(trimmed);
    void loadWallet(trimmed);
  }

  function moveToSafe(holding: Holding) {
    setSwapSourceMint(holding.mint);
    setView("save");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const tabs: { id: View; label: string; icon: React.ReactNode }[] = [
    { id: "overview", label: "Your wallet", icon: <Wallet size={16} strokeWidth={2.25} /> },
    { id: "save", label: "Save for a goal", icon: <PiggyBank size={16} strokeWidth={2.25} /> },
    { id: "fund", label: "Share a funding link", icon: <Link2 size={16} strokeWidth={2.25} /> },
  ];

  return (
    <div className="min-h-screen">
      <Starfield />
      <header className="app-header sticky top-0 z-40">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center gap-x-2 gap-y-2.5 lg:gap-x-4 px-4 py-3.5 sm:px-6">
          <Logo />
          <nav className="tab-track order-3 flex w-full lg:order-none lg:mx-auto lg:w-auto" aria-label="Main views">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`tab-${t.id}`}
                aria-current={view === t.id ? "page" : undefined}
                className="tab-btn flex-1 whitespace-nowrap px-1.5 py-2.5 text-[12.5px] font-extrabold min-[420px]:text-[13px] sm:px-4 sm:text-sm lg:flex-none lg:px-5"
                data-active={view === t.id}
                onClick={() => setView(t.id)}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 lg:ml-0">
            <label className="sr-only" htmlFor="currency-select">
              Display currency
            </label>
            <select
              id="currency-select"
              data-testid="currency-select"
              className="rounded-full border px-4 py-2.5 text-sm font-extrabold"
              style={{ borderColor: "rgba(255,255,255,0.16)" }}
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} {c.symbol}
                </option>
              ))}
            </select>
            <WalletMultiButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1120px] px-4 pb-16 pt-6 sm:px-6">
        <section className="card rise-in p-3.5 sm:p-4" aria-label="Wallet picker" style={{ borderRadius: 28 }}>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2.5 text-sm font-bold">
              <span className="icon-chip"><Wallet size={17} strokeWidth={2} /></span> Wallet
            </span>
            <form
              className="flex min-w-0 flex-1 basis-full gap-2 sm:basis-auto"
              onSubmit={(e) => {
                e.preventDefault();
                inspect(addressInput);
              }}
            >
              <label className="sr-only" htmlFor="address-input">
                Solana address
              </label>
              <input
                id="address-input"
                data-testid="address-input"
                className="num min-w-0 flex-1 rounded-full border px-5 py-3 text-sm font-medium"
                style={{ borderColor: "rgba(255,255,255,0.16)" }}
                placeholder="Paste a Solana wallet address"
                value={addressInput}
                onChange={(e) => setAddressInput(e.target.value)}
              />
              <button type="submit" className="btn-primary inline-flex items-center gap-1.5 px-6 py-3 text-sm font-extrabold">
                <Search size={15} strokeWidth={2.25} /> Check wallet
              </button>
            </form>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium" style={{ color: "#b6b0dc" }}>
              Try a sample wallet:
            </span>
            {SAMPLE_WALLETS.map((w) => (
              <button
                key={w.address}
                type="button"
                data-testid={`sample-${w.label}`}
                aria-pressed={address === w.address}
                className="chip px-4 py-2 text-xs font-extrabold"
                data-active={address === w.address}
                onClick={() => { setAddressInput(""); inspect(w.address); }}
              >
                {w.label}
              </button>
            ))}
            {wallet && !walletLoading && (
              <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold" style={{ borderColor: "rgba(46,230,168,0.4)", color: "#2ee6a8", background: "rgba(46,230,168,0.14)" }}>
                <span className="pulse-dot inline-block h-2 w-2 rounded-full" style={{ background: "#2ee6a8" }} />
                Live data
              </span>
            )}
            <span className="num ml-auto text-xs" style={{ color: "#b6b0dc" }}>
              Viewing {shortAddress(address)}
              {connected && publicKey?.toBase58() === address ? " (your connected wallet)" : ""}
            </span>
          </div>
        </section>

        <div key={view} className="view-enter">
        {view === "overview" && (
          <Overview
            wallet={wallet}
            walletError={walletError}
            walletLoading={walletLoading}
            benchmark={benchmark}
            benchmarkError={benchmarkError}
            currency={currency}
            fxRates={fxRates}
            money={money}
            signedMoney={signedMoney}
            onRetry={() => {
              void loadWallet(address);
              void loadBenchmark();
            }}
            onMoveToSafe={moveToSafe}
            onStartSaving={() => { setView("save"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          />
        )}
        {view === "save" && (
          <SaveView
            wallet={wallet}
            benchmark={benchmark}
            benchmarkError={benchmarkError}
            currency={currency}
            fxRates={fxRates}
            money={money}
            goals={goals}
            setGoals={setGoals}
            swapSourceMint={swapSourceMint}
            setSwapSourceMint={setSwapSourceMint}
            connected={connected}
            publicKey={publicKey?.toBase58() ?? null}
            sendTransaction={sendTransaction}
            connection={connection}
          />
        )}
        {view === "fund" && <FundView goals={goals} address={address} />}
        </div>

        <HowItWorks />

        <footer className="app-footer mt-12 text-[13px] leading-6">
          <p>
            Solmark shows what your Solana money is worth in your own currency. It also shows what the same money
            would have done in gold, bitcoin, or SOL. Data by CoinGecko API. Trades go through Jupiter. This is not financial advice.
          </p>
          <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
            <a
              href="#how-it-works"
              data-testid="footer-how-link"
              className="font-bold text-[#b79cff] underline-offset-4 hover:underline"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              How it works
            </a>
            <a
              href="#faq"
              data-testid="footer-faq-link"
              className="font-bold text-[#b79cff] underline-offset-4 hover:underline"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById("faq")?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              Questions and answers
            </a>
          </p>
          <p className="mt-1">Built for the Solana and CoinGecko Long Tail Hackathon, Consumer Apps track.</p>
        </footer>
      </main>
    </div>
  );
}

const FAQ_ITEMS: { q: string; a: string }[] = [
  {
    q: "Do I need a wallet to look?",
    a: "No. Pick a sample wallet, or paste any Solana address. You see what it is worth, what it gained or lost, and the gold comparison right away. There is nothing to sign up for.",
  },
  {
    q: "Does Solmark hold my money?",
    a: "No. Solmark never holds your money or your keys. Looking only reads your wallet. If you trade, you approve it in your own wallet. The new tokens go straight to your wallet.",
  },
  {
    q: "What is long tail?",
    a: "Long tail means small risky tokens outside the big names. They can gain a lot, and they can also lose most of their value or become hard to sell.",
  },
  {
    q: "What is PAXG?",
    a: "PAXG is a token backed by real gold kept in a vault. One PAXG follows the price of one ounce of gold. Holding it is close to holding gold, but on Solana.",
  },
  {
    q: "What does Move to Safe do?",
    a: "It opens Save for a goal with that token ready to trade. You pick what it becomes, for example dollars, gold, or bitcoin. You see the price first. Then you approve in your own wallet.",
  },
  {
    q: "Where does the data come from?",
    a: "Balances, gains and losses, and prices come from the CoinGecko API. Trades go through Jupiter. Jupiter looks across Solana trading pools and finds a good price for you.",
  },
  {
    q: "Why do some tokens show letters, not a logo?",
    a: "Solmark shows the real logo from CoinGecko when there is one. A very small or new token may have no logo in CoinGecko yet. Then Solmark shows its first letters in a circle, so the token is still easy to spot.",
  },
  {
    q: "Does it cost anything?",
    a: "Looking is free. A trade pays the normal small Solana fee. You also pay the price you see before you approve. Solmark adds no fee of its own.",
  },
];

function HowItWorks() {
  const [open, setOpen] = useState<number | null>(0);
  const steps = [
    {
      icon: <MousePointerClick size={20} strokeWidth={2} />,
      title: "Pick a wallet",
      body: "Paste a Solana address or tap a sample wallet. No sign up, and nothing to connect just to look.",
    },
    {
      icon: <BarChart3 size={20} strokeWidth={2} />,
      title: "See what you have",
      body: "See what your money is worth in your own currency. See where it is. See what the same money would have done in gold, bitcoin, or SOL.",
    },
    {
      icon: <Target size={20} strokeWidth={2} />,
      title: "Save for a goal",
      body: "Set a goal. Move risky tokens into dollars, gold, or bitcoin with one trade you approve. Or share a funding link so others can send SOL to your goal.",
    },
  ];
  return (
    <section id="how-it-works" aria-label="How it works" className="card rise-in mt-6 scroll-mt-24 p-5 sm:p-8" style={{ borderRadius: 28 }}>
      <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">How it works</h2>
      <p className="mt-1.5 max-w-[620px] text-sm leading-6 text-[#b6b0dc]">
        Three steps. Looking is free. It only reads your wallet. Your money stays in your wallet the whole time.
      </p>
      <ol className="stagger mt-6 grid gap-3 sm:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className="rounded-3xl bg-[rgba(255,255,255,0.07)] p-5">
            <span className="flex items-center gap-2.5">
              <span className="icon-chip">{s.icon}</span>
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#b79cff]">Step {i + 1}</span>
            </span>
            <h3 className="mt-3 text-base font-extrabold">{s.title}</h3>
            <p className="mt-1.5 text-sm leading-6 text-[#cfc9f2]">{s.body}</p>
          </li>
        ))}
      </ol>

      <h3 id="faq" className="mt-9 scroll-mt-24 text-lg font-extrabold tracking-tight">
        Questions and answers
      </h3>
      <div className="mt-3 divide-y divide-[rgba(255,255,255,0.10)]">
        {FAQ_ITEMS.map((item, i) => {
          const isOpen = open === i;
          return (
            <div key={item.q}>
              <button
                type="button"
                data-testid={`faq-q-${i}`}
                aria-expanded={isOpen}
                aria-controls={`faq-panel-${i}`}
                className="flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-4 py-3.5 text-left text-[15px] font-bold"
                onClick={() => setOpen(isOpen ? null : i)}
              >
                {item.q}
                <ChevronDown
                  size={18}
                  strokeWidth={2.25}
                  className="shrink-0 text-[#b79cff] transition-transform duration-300"
                  style={{ transform: isOpen ? "rotate(180deg)" : "none" }}
                />
              </button>
              <div
                id={`faq-panel-${i}`}
                data-testid={`faq-a-${i}`}
                className="grid transition-[grid-template-rows,opacity] duration-300 ease-out"
                style={{ gridTemplateRows: isOpen ? "1fr" : "0fr", opacity: isOpen ? 1 : 0 }}
              >
                <div className="overflow-hidden">
                  <p className="max-w-[720px] pb-4 text-sm leading-6 text-[#cfc9f2]">{item.a}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-5 text-[13px] leading-6 text-[#b6b0dc]">
        Data by CoinGecko API. Trades go through Jupiter. This is not financial advice.
      </p>
    </section>
  );
}

interface OverviewProps {
  wallet: WalletResponse | null;
  walletError: string | null;
  walletLoading: boolean;
  benchmark: BenchmarkResponse | null;
  benchmarkError: string | null;
  currency: CurrencyCode;
  fxRates: Record<string, number> | null;
  money: (usd: number | null) => string;
  signedMoney: (usd: number | null) => string;
  onRetry: () => void;
  onMoveToSafe: (h: Holding) => void;
  onStartSaving: () => void;
}

function Overview(p: OverviewProps) {
  const [filter, setFilter] = useState<"all" | Bucket>("all");
  const [sliderUsd, setSliderUsd] = useState(1000);
  const [chartPeriod, setChartPeriod] = useState<{ label: string; pcts: Record<string, number> }>({
    label: "past year",
    pcts: {},
  });
  const wallet = p.wallet;
  const pnl = wallet?.pnl;
  const invested = pnl?.longTailInvestedUsd ?? null;
  const useSlider = !invested || invested <= 0;
  const capital = useSlider ? sliderUsd : invested;
  const returns = p.benchmark?.returns1Y;
  const animatedTotal = useCountUp(convert(wallet?.totalValueUsd ?? 0, p.currency, p.fxRates));
  const animatedNet = useCountUp(convert(pnl?.netPnlUsd ?? 0, p.currency, p.fxRates));

  const comparison = useMemo(() => {
    if (!returns) return [];
    const rows: { label: string; note: string; valueUsd: number | null; highlight?: boolean; iconSymbol?: string }[] = [];
    if (!useSlider && pnl?.longTailNetPnlUsd !== null && pnl?.longTailNetPnlUsd !== undefined) {
      rows.push({
        label: "Your small risky tokens",
        note: "Your real result, from your trade history",
        valueUsd: capital + pnl.longTailNetPnlUsd,
        highlight: true,
      });
    } else {
      rows.push({ label: "Starting amount", note: "The amount being compared", valueUsd: capital, highlight: true });
    }
    const goldPct = chartPeriod.pcts.gold ?? returns.gold;
    const btcPct = chartPeriod.pcts.btc ?? returns.bitcoin;
    const solPct = chartPeriod.pcts.sol ?? returns.solana;
    const periodName = chartPeriod.label === "past year" ? "Past year" : chartPeriod.label[0].toUpperCase() + chartPeriod.label.slice(1);
    rows.push({ iconSymbol: "PAXG", label: "Physical gold (PAXG)", note: `${periodName} change ${formatPct(goldPct)}`, valueUsd: capital * (1 + goldPct / 100) });
    rows.push({ iconSymbol: "cbBTC", label: "Bitcoin (cbBTC)", note: `${periodName} change ${formatPct(btcPct)}`, valueUsd: capital * (1 + btcPct / 100) });
    rows.push({ iconSymbol: "SOL", label: "SOL", note: `${periodName} change ${formatPct(solPct)}`, valueUsd: capital * (1 + solPct / 100) });
    return rows;
  }, [returns, capital, useSlider, pnl, chartPeriod]);

  if (p.walletLoading && !wallet) {
    return (
      <div className="mt-6 space-y-4">
        <LoadingCard label="Loading wallet balances from CoinGecko" />
        <LoadingCard label="Loading one year of gold, bitcoin, and SOL prices" />
      </div>
    );
  }
  if (p.walletError || !wallet) {
    return (
      <div className="mt-6 space-y-4">
        <h1 className="text-[28px] font-extrabold tracking-tight sm:text-[32px]">Is your Solana money beating gold?</h1>
        <ErrorCard title="Wallet data is not available yet" message={p.walletError ?? "No wallet data returned."} onRetry={p.onRetry} />
        {p.benchmarkError && <ErrorCard title="Gold, bitcoin, and SOL prices are not available yet" message={p.benchmarkError} onRetry={p.onRetry} />}
      </div>
    );
  }

  const total = wallet.totalValueUsd;
  const bucketRows: { bucket: Bucket; texClass: string; cardClass: string; iconSymbol: string }[] = [
    { bucket: "cash", texClass: "tex-cash", cardClass: "bucket-cash", iconSymbol: "USDC" },
    { bucket: "core", texClass: "tex-core", cardClass: "bucket-core", iconSymbol: "SOL" },
    { bucket: "longtail", texClass: "tex-longtail", cardClass: "bucket-longtail", iconSymbol: "BONK" },
  ];
  const filtered = wallet.holdings.filter((h) => filter === "all" || h.bucket === filter);
  const netPositive = (pnl?.netPnlUsd ?? 0) >= 0;
  const goldPct = chartPeriod.pcts.gold ?? returns?.gold ?? 0;

  return (
    <div className="mt-5 space-y-5">
      <section className="hero-navy rise-in p-6 sm:p-9" aria-label="Portfolio summary">
        <span className="moon-wrap" aria-hidden="true" data-testid="moon"><span className="moon" /><span className="moon-cloud" /></span><span className="shooting-star" aria-hidden="true" /><span className="orbit-satellite" aria-hidden="true"><span className="orbit-satellite-dot" /></span>
        <h1 className="max-w-xl text-[34px] font-extrabold leading-[1.08] tracking-tight sm:text-[44px]">
          Is your Solana money beating gold?
        </h1>
        <p className="hero-muted mt-3 max-w-xl text-[15px] leading-6">
          This is what your wallet is worth, what you gained or lost, and what the same money would
          have done in gold, bitcoin, or SOL.
        </p>
        <p className="mt-4 inline-flex rounded-full px-4 py-2 text-sm font-bold" style={{ background: "rgba(245,184,74,0.16)", color: "#ffd98a" }}>
          Gold {goldPct >= 0 ? "gained" : "lost"} {Math.abs(goldPct).toFixed(1)}% in the past year. Your result is just below.
        </p>
        <p className="hero-faint mt-7 text-xs font-extrabold uppercase tracking-[0.14em]">
          Your money in this wallet
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-3">
          <p className="num text-5xl font-extrabold tracking-tight sm:text-6xl" data-testid="total-value">
            {formatConvertedMoney(animatedTotal, p.currency)}
          </p>
          {pnl?.netPnlUsd !== null && pnl?.netPnlUsd !== undefined ? (
            <div>
              <span
                className="num inline-flex rounded-full px-3.5 py-1.5 text-sm font-extrabold"
                style={{
                  background: netPositive ? "rgba(46,230,168,0.16)" : "rgba(255,107,107,0.2)",
                  color: netPositive ? "#5df2b8" : "#ffb3b3",
                }}
              >
                {(animatedNet < 0 ? "−" : "+") + formatConvertedMoney(Math.abs(animatedNet), p.currency)} all time
              </span>
              <p className="hero-muted num mt-2 text-sm">
                From tokens you already sold: {p.signedMoney(pnl.totalRealizedUsd)}. From tokens you still hold: {p.signedMoney(pnl.totalUnrealizedUsd)}.
              </p>
            </div>
          ) : (
            <p className="hero-muted max-w-sm text-sm leading-6">
              CoinGecko has no profit and loss history for this wallet. Balances are still current.
            </p>
          )}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          <span className="token-stack flex -space-x-2.5" aria-hidden="true">
            {wallet.holdings.slice(0, 5).map((h) => (
              <span key={h.mint} className="stack-pop flex rounded-full ring-[3px] ring-[#241a52]">
                <TokenDisc holding={h} />
              </span>
            ))}
          </span>
          <p className="hero-muted num text-sm">
            {wallet.totalHoldings} holdings. Updated {new Date(wallet.fetchedAt).toLocaleTimeString()}.
            {(pnl?.winCount !== null && pnl?.winCount !== undefined) || pnl?.topWinner || pnl?.topLoser
              ? ` ${pnl.winCount ?? 0} tokens in profit, ${pnl.lossCount ?? 0} at a loss.`
              : ""}
            {pnl?.topWinner ? ` Best: ${pnl.topWinner.symbol} ${p.signedMoney(pnl.topWinner.pnlUsd)}.` : ""}
            {pnl?.topLoser ? ` Worst: ${pnl.topLoser.symbol} ${p.signedMoney(pnl.topLoser.pnlUsd)}.` : ""}
            {pnl?.recentTradeCount ? ` ${pnl.recentTradeCount} recent trades on record.` : ""}
          </p>
        </div>
        <div className="mt-7 flex flex-wrap gap-3">
          <button type="button" data-testid="hero-see-comparison" className="btn-gold px-6 py-3 text-sm font-extrabold"
            onClick={() => document.getElementById("solmark-check")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
            <span className="inline-flex items-center gap-2">See the gold comparison <ArrowRight className="cta-arrow" size={16} strokeWidth={2.5} /></span>
          </button>
          <button type="button" data-testid="hero-start-saving" className="rounded-full px-6 py-3 text-sm font-extrabold text-white transition hover:bg-white/20"
            style={{ background: "rgba(255,248,234,0.08)", border: "1.5px solid rgba(245,184,74,0.55)" }}
            onClick={p.onStartSaving}>
            <span className="inline-flex items-center gap-2">Save for a goal <ArrowRight className="cta-arrow" size={16} strokeWidth={2.5} /></span>
          </button>
        </div>
      </section>

      {wallet.warnings.map((w) => (
        <p key={w} className="rounded-[20px] px-5 py-3.5 text-sm font-medium" style={{ background: "rgba(255,209,102,0.14)", color: "#ffd166" }}>
          {w}
        </p>
      ))}

      <section className="card rise-in p-6 sm:p-7" aria-label="Where your money is">
        <h2 className="text-xl font-extrabold tracking-tight">Where your money is</h2>
        <p className="mt-1 max-w-2xl text-sm leading-6" style={{ color: "#b6b0dc" }}>
          Cash means dollar tokens that aim to stay worth one dollar. Steadier assets are gold, bitcoin, and SOL. Long tail means small risky tokens.
        </p>
        <div className="stagger mt-5 grid gap-3.5 sm:grid-cols-3">
          {bucketRows.map(({ bucket, texClass, cardClass, iconSymbol }) => {
            const share = total > 0 ? (wallet.buckets[bucket].valueUsd / total) * 100 : 0;
            return (
              <div key={bucket} className={`${cardClass} rounded-[22px] p-5`}>
                <p className="flex items-center gap-2.5 text-sm font-extrabold">
                  <CryptoIcon symbol={iconSymbol} size={26} />
                  {BUCKET_LABELS[bucket]}
                </p>
                <p className="num mt-3 text-[26px] font-extrabold tracking-tight">{p.money(wallet.buckets[bucket].valueUsd)}</p>
                <p className="num mt-0.5 text-sm font-semibold" style={{ color: "#b6b0dc" }}>
                  {share.toFixed(1)}% of your money
                </p>
                <div className="bucket-bar mt-4 h-2 overflow-hidden rounded-full" role="img" aria-label={`${BUCKET_LABELS[bucket]} share ${share.toFixed(1)} percent`}>
                  <div className={`bar-grow bar-fill h-full rounded-full ${texClass}`} style={{ width: `${share}%` }} />
                </div>
              </div>
            );
          })}
        </div>
        {wallet.lowLiquidityCount > 0 && (
          <p className="mt-5 rounded-[20px] px-5 py-3.5 text-sm leading-6" style={{ background: "rgba(255,209,102,0.14)", color: "#ffd166" }}>
            {wallet.lowLiquidityCount} small risky {wallet.lowLiquidityCount === 1 ? "token sits" : "tokens sit"} in a thin pool under $10,000. A thin pool means few buyers, so selling can be hard. It can also push the price down.
          </p>
        )}
      </section>

      <section id="solmark-check" className="card rise-in scroll-mt-28 p-6 sm:p-7" aria-label="Solmark check">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-extrabold tracking-tight">The Solmark Check</h2>
          <span className="text-xs font-semibold" style={{ color: "#b6b0dc" }}>
            Real prices. Data by CoinGecko API.
          </span>
        </div>
        <p className="mt-1 max-w-2xl text-sm leading-6" style={{ color: "#b6b0dc" }}>
          Every line starts at 100. It shows what $100 in each choice became. Hover or tap the chart to read
          any week. Tap a name to hide or show its line.
        </p>
        {p.benchmark ? (
          <>
            <div className="mt-4">
              <LineChart
                dates={p.benchmark.series.map((s) => s.date)}
                series={[
                  { key: "btc", label: "Bitcoin", iconSymbol: "BTC", color: "#2ee6a8", values: p.benchmark.series.map((s) => s.btcIndex) },
                  { key: "sol", label: "SOL", iconSymbol: "SOL", color: "#9d7bff", values: p.benchmark.series.map((s) => s.solIndex) },
                  { key: "gold", label: "Gold (PAXG)", iconSymbol: "PAXG", color: "#ffd166", values: p.benchmark.series.map((s) => s.goldIndex) },
                ]}
                formatValue={(v) => formatPct(v - 100)}
                ariaLabel="Price index for bitcoin, SOL, and gold, starting at 100"
                onRangeChange={(_range, label, pcts) => setChartPeriod({ label, pcts })}
              />
            </div>
            <p className="mt-3 rounded-[20px] px-5 py-3.5 text-sm font-medium leading-6" style={{ background: "rgba(46,230,168,0.12)", color: "#5df2b8" }} data-testid="chart-conclusion">
              Gold {goldPct >= 0 ? "gained" : "lost"} {Math.abs(goldPct).toFixed(1)}% in the {chartPeriod.label}.
              {useSlider
                ? " Pick an amount below. See what it would have become in each choice."
                : " Below, your small risky tokens sit next to the same money in each choice."}
            </p>
            {useSlider && (
              <div className="mt-5 max-w-md">
                <label htmlFor="capital-slider" className="text-sm font-bold">
                  Amount to compare: <span className="num font-extrabold">{p.money(sliderUsd)}</span>
                </label>
                <input
                  id="capital-slider"
                  data-testid="capital-slider"
                  type="range"
                  min={100}
                  max={10000}
                  step={100}
                  value={sliderUsd}
                  onChange={(e) => setSliderUsd(Number(e.target.value))}
                  className="mt-2 w-full"
                />
                <p className="text-xs leading-5" style={{ color: "#b6b0dc" }}>
                  We found no record of this wallet buying small risky tokens. So the comparison uses this amount.
                </p>
              </div>
            )}
            <div className="stagger mt-5 grid gap-3.5 sm:grid-cols-2">
              {comparison.map((row) => (
                <div key={row.label} className="token-card flex items-center gap-3 px-4 py-4 sm:gap-3.5 sm:px-5">
                  {row.iconSymbol ? (
                    <CryptoIcon symbol={row.iconSymbol} size={38} />
                  ) : (
                    <span className="icon-chip" style={{ width: 40, height: 40 }}>
                      <Wallet size={18} strokeWidth={2} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className={row.highlight ? "font-extrabold" : "font-bold"}>{row.label}</p>
                    <p className="text-xs leading-5" style={{ color: "#b6b0dc" }}>
                      {row.note}
                    </p>
                  </div>
                  <p className="num shrink-0 text-base font-extrabold sm:text-lg">{p.money(row.valueUsd)}</p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="mt-5">
            <ErrorCard title="Gold, bitcoin, and SOL prices are not available yet" message={p.benchmarkError ?? "Still loading those prices."} onRetry={p.onRetry} />
          </div>
        )}
      </section>

      <section className="card rise-in p-6 sm:p-7" aria-label="Holdings">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold tracking-tight">Your tokens</h2>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter holdings by bucket">
            {(
              [
                ["all", "All"],
                ["cash", "Cash"],
                ["core", "Steadier"],
                ["longtail", "Small risky"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                data-testid={`filter-${id}`}
                aria-pressed={filter === id}
                className="chip px-4 py-2 text-xs font-extrabold"
                data-active={filter === id}
                onClick={() => setFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-1 text-sm" style={{ color: "#b6b0dc" }}>
          Biggest first. Move to Safe opens Save for a goal with that token ready to trade into dollars, gold, or bitcoin. Tokens worth less than one cent are hidden.
        </p>
        <ul key={filter} className="stagger mt-5 grid gap-3.5 md:grid-cols-2" data-testid="holdings-grid">
          {filtered.map((h) => {
            const pnlUsd =
              h.realizedUsd !== null || h.unrealizedUsd !== null ? (h.realizedUsd ?? 0) + (h.unrealizedUsd ?? 0) : null;
            return (
              <li key={h.mint} data-testid={`holding-${h.symbol}`} className="token-card p-5">
                <div className="flex items-start gap-3.5">
                  <TokenDisc holding={h} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[17px] font-extrabold leading-snug">{h.name}</p>
                    <p className="num text-[13px] font-medium" style={{ color: "#b6b0dc" }}>
                      {formatAmount(h.balance)} {h.symbol}. {BUCKET_LABELS[h.bucket]}.
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="num shrink-0 text-base font-extrabold sm:text-[17px]">{p.money(h.valueUsd)}</p>
                    <p
                      className="num text-[13px] font-bold"
                      style={{ color: h.change24hPct === null ? "#b6b0dc" : h.change24hPct >= 0 ? "#2ee6a8" : "#ff7a90" }}
                    >
                      {h.change24hPct === null ? "24h not available" : `${formatPct(h.change24hPct)} today`}
                    </p>
                  </div>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <dt className="text-[10px] font-extrabold uppercase tracking-normal sm:text-[11px] sm:tracking-wide" style={{ color: "#b6b0dc" }}>Balance</dt>
                    <dd className="num mt-0.5 font-bold">{formatAmount(h.balance)}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-extrabold uppercase tracking-normal sm:text-[11px] sm:tracking-wide" style={{ color: "#b6b0dc" }}>Gained or lost</dt>
                    <dd
                      className="num mt-0.5 font-bold"
                      style={{ color: pnlUsd === null ? "#b6b0dc" : pnlUsd >= 0 ? "#2ee6a8" : "#ff7a90" }}
                    >
                      {pnlUsd === null ? "Not available" : p.signedMoney(pnlUsd)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-extrabold uppercase tracking-normal sm:text-[11px] sm:tracking-wide" style={{ color: "#b6b0dc" }}>Easy to sell?</dt>
                    <dd className="mt-0.5 font-bold" style={{ color: h.lowLiquidity ? "#ffd166" : "#2ee6a8" }}>
                      {h.lowLiquidity ? "Hard to sell" : "Yes, easy"}
                    </dd>
                  </div>
                </dl>
                {h.bucket !== "cash" && !h.lowLiquidity && (
                  <button
                    type="button"
                    data-testid={`move-${h.symbol}`}
                    className="btn-dark mt-4 inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-extrabold"
                    onClick={() => p.onMoveToSafe(h)}
                  >
                    Move to Safe <ArrowRight className="cta-arrow" size={15} strokeWidth={2.25} />
                  </button>
                )}
              </li>
            );
          })}
          {filtered.length === 0 && (
            <li className="py-10 text-center text-sm md:col-span-2" style={{ color: "#b6b0dc" }}>
              No tokens of this kind in this wallet. Tap All to see everything.
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
interface SaveProps {
  wallet: WalletResponse | null;
  benchmark: BenchmarkResponse | null;
  benchmarkError: string | null;
  currency: CurrencyCode;
  fxRates: Record<string, number> | null;
  money: (usd: number | null) => string;
  goals: Goal[];
  setGoals: (g: Goal[]) => void;
  swapSourceMint: string;
  setSwapSourceMint: (m: string) => void;
  connected: boolean;
  publicKey: string | null;
  sendTransaction: ReturnType<typeof useWallet>["sendTransaction"];
  connection: ReturnType<typeof useConnection>["connection"];
}

interface QuoteState {
  raw: Record<string, unknown>;
  outAmount: string;
  priceImpactPct: string;
  route: string;
}

function SaveView(p: SaveProps) {
  const [selectedGoalId, setSelectedGoalId] = useState<string>("");
  const [newName, setNewName] = useState("");
  const [newTarget, setNewTarget] = useState("");
  const [targetMint, setTargetMint] = useState(ASSETS.USDC.mint);
  const [amount, setAmount] = useState("0.1");
  const [quote, setQuote] = useState<QuoteState | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [swapStatus, setSwapStatus] = useState<string | null>(null);
  const [txSignature, setTxSignature] = useState<string | null>(null);
  const [swapping, setSwapping] = useState(false);
  const [deletedGoal, setDeletedGoal] = useState<{ goal: Goal; index: number } | null>(null);
  const [addGoalError, setAddGoalError] = useState<string | null>(null);
  const [goalsSavedTick, setGoalsSavedTick] = useState(false);
  const [strategyPeriod, setStrategyPeriod] = useState<{ label: string; pcts: Record<string, number> }>({
    label: "past year",
    pcts: {},
  });
  const goalsFirstRender = useRef(true);
  const animatedPool = useCountUp(convert(p.wallet ? p.wallet.buckets.cash.valueUsd + p.wallet.buckets.core.valueUsd : 0, p.currency, p.fxRates));

  useEffect(() => {
    const saved = window.localStorage.getItem("solmark.selectedGoal.v1") ?? window.localStorage.getItem(`${LEGACY_PREFIX}selectedGoal.v1`);
    if (saved) setSelectedGoalId(saved);
  }, []);
  useEffect(() => {
    if (selectedGoalId) window.localStorage.setItem("solmark.selectedGoal.v1", selectedGoalId);
  }, [selectedGoalId]);
  useEffect(() => {
    if (goalsFirstRender.current) {
      goalsFirstRender.current = false;
      return;
    }
    setGoalsSavedTick(true);
    const timer = window.setTimeout(() => setGoalsSavedTick(false), 2200);
    return () => window.clearTimeout(timer);
  }, [p.goals]);

  const selectedGoal = p.goals.find((g) => g.id === selectedGoalId) ?? p.goals[0];
  const strategy = STRATEGIES.find((s) => s.id === selectedGoal?.strategyId) ?? STRATEGIES[0];

  const sourceOptions = useMemo<TokenOption[]>(() => {
    const options: TokenOption[] = [
      { mint: ASSETS.SOL.mint, symbol: "SOL", name: "Solana", decimals: 9, lowLiquidity: false, balance: null, imageUrl: null },
      { mint: ASSETS.USDC.mint, symbol: "USDC", name: "USD Coin", decimals: 6, lowLiquidity: false, balance: null, imageUrl: null },
    ];
    for (const h of p.wallet?.holdings ?? []) {
      if (options.some((o) => o.mint === h.mint)) {
        const existing = options.find((o) => o.mint === h.mint);
        if (existing) existing.balance = h.balance;
        continue;
      }
      options.push({
        mint: h.mint,
        symbol: h.symbol,
        name: h.name,
        decimals: h.decimals ?? Object.values(ASSETS).find((a) => a.mint === h.mint)?.decimals ?? null,
        lowLiquidity: h.lowLiquidity,
        balance: h.balance,
        imageUrl: h.imageUrl,
      });
    }
    return options;
  }, [p.wallet]);

  const source = sourceOptions.find((o) => o.mint === p.swapSourceMint) ?? sourceOptions[0];
  const target = TARGET_ASSETS.find((a) => a.mint === targetMint) ?? TARGET_ASSETS[0];
  const cashCoreUsd = p.wallet ? p.wallet.buckets.cash.valueUsd + p.wallet.buckets.core.valueUsd : null;
  const goalTargetUsd = (goal: Goal) =>
    goal.currency === "USD" ? goal.target : goal.target / (p.fxRates?.[goal.currency.toLowerCase()] || 1);
  const allocation = allocateGoals(
    p.goals.map((goal) => ({ targetUsd: goalTargetUsd(goal), alreadySavedUsd: goal.allocatedUsd })),
    cashCoreUsd ?? 0,
  );

  const strategySeries = useMemo(() => {
    if (!p.benchmark) return null;
    const key = strategy.id === "steady" ? "steadyIndex" : strategy.id === "balanced" ? "balancedIndex" : "growthIndex";
    return p.benchmark.series.map((s) => s[key]);
  }, [p.benchmark, strategy.id]);
  const strategyReturn = p.benchmark
    ? strategy.id === "steady"
      ? p.benchmark.returns1Y.steady
      : strategy.id === "balanced"
        ? p.benchmark.returns1Y.balanced
        : p.benchmark.returns1Y.growth
    : null;

  function updateGoal(id: string, patch: Partial<Goal>) {
    p.setGoals(p.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  }

  function deleteGoal(goal: Goal, index: number) {
    setDeletedGoal({ goal, index });
    p.setGoals(p.goals.filter((g) => g.id !== goal.id));
  }

  function undoDeleteGoal() {
    if (!deletedGoal) return;
    const next = [...p.goals];
    next.splice(Math.min(deletedGoal.index, next.length), 0, deletedGoal.goal);
    p.setGoals(next);
    setDeletedGoal(null);
  }

  function addGoal() {
    const targetValue = Number(newTarget);
    if (!newName.trim()) {
      setAddGoalError("Give the goal a name first, for example Trip to Kyoto.");
      return;
    }
    if (!Number.isFinite(targetValue) || targetValue <= 0) {
      setAddGoalError(`Enter a target above zero in ${p.currency}.`);
      return;
    }
    setAddGoalError(null);
    const goal: Goal = {
      id: `goal-${Date.now()}`,
      name: newName.trim(),
      target: targetValue,
      currency: p.currency,
      strategyId: "steady",
      allocatedUsd: 0,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    p.setGoals([...p.goals, goal]);
    setSelectedGoalId(goal.id);
    setNewName("");
    setNewTarget("");
  }

  async function fetchQuote() {
    setQuote(null);
    setQuoteError(null);
    setTxSignature(null);
    setSwapStatus(null);
    if (source.mint === target.mint) {
      setQuoteError(`That is the same token on both sides. Pick a different token to trade into, for example dollars, gold, or bitcoin.`);
      return;
    }
    if (source.lowLiquidity) {
      setQuoteError("This token is hard to sell. CoinGecko says its trading pool holds under $10,000, so few buyers are there. Solmark will not trade it. Pick another token.");
      return;
    }
    if (source.decimals === null) {
      setQuoteError("CoinGecko does not list how this token is divided into small units. Solmark cannot trade it safely. Pick another token.");
      return;
    }
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setQuoteError("Type an amount above zero, then tap See the price now.");
      return;
    }
    const rawAmount = Math.round(parsed * 10 ** source.decimals).toString();
    setQuoteLoading(true);
    try {
      const qs = new URLSearchParams({
        inputMint: source.mint,
        outputMint: target.mint,
        amount: rawAmount,
        slippageBps: "50",
      });
      const res = await fetch(`/api/jupiter/quote?${qs.toString()}`);
      const data = (await res.json()) as Record<string, unknown> & { error?: string };
      if (!res.ok) throw new Error(data.error || "Jupiter could not price this trade. Try again in a moment.");
      const routePlan = Array.isArray(data.routePlan) ? data.routePlan : [];
      const route = routePlan
        .map((step) => {
          const info = (step as { swapInfo?: { label?: string } }).swapInfo;
          return info?.label ?? "";
        })
        .filter(Boolean)
        .join(", ");
      setQuote({
        raw: data,
        outAmount: String(data.outAmount ?? "0"),
        priceImpactPct: String(data.priceImpactPct ?? "0"),
        route: route || "Jupiter",
      });
    } catch (err) {
      setQuoteError(err instanceof Error ? err.message : "Jupiter could not price this trade. Try again in a moment.");
    } finally {
      setQuoteLoading(false);
    }
  }

  async function executeSwap() {
    if (!quote || !p.publicKey) return;
    setSwapping(true);
    setSwapStatus("Preparing your trade with Jupiter.");
    setTxSignature(null);
    try {
      const res = await fetch("/api/jupiter/swap", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ quoteResponse: quote.raw, userPublicKey: p.publicKey }),
      });
      const data = (await res.json()) as { swapTransaction?: string; error?: string };
      if (!res.ok || !data.swapTransaction) throw new Error(data.error || "The trade could not be prepared. Nothing was sent. Try again.");
      const tx = VersionedTransaction.deserialize(Buffer.from(data.swapTransaction, "base64"));
      setSwapStatus("Approve the trade in your wallet.");
      const signature = await p.sendTransaction(tx, p.connection);
      setSwapStatus("Trade sent. Waiting for Solana to confirm it.");
      const latest = await p.connection.getLatestBlockhash("confirmed");
      await p.connection.confirmTransaction({ signature, ...latest }, "confirmed");
      setTxSignature(signature);
      setSwapStatus(
        "Done. Solana confirmed your trade. Your new tokens now count toward this goal. They are not counted twice.",
      );
    } catch (err) {
      setSwapStatus(err instanceof Error ? err.message : "The trade did not finish. Check your wallet before you try again.");
    } finally {
      setSwapping(false);
    }
  }

  const outDisplay = quote ? formatAmount(Number(quote.outAmount) / 10 ** target.decimals) : null;

  return (
    <div className="mt-5 space-y-5">
      <section className="hero-navy rise-in p-6 sm:p-9" aria-label="Save for a goal">
        <span className="moon-wrap" aria-hidden="true" data-testid="moon"><span className="moon" /><span className="moon-cloud" /></span><span className="shooting-star" aria-hidden="true" /><span className="orbit-satellite" aria-hidden="true"><span className="orbit-satellite-dot" /></span>
        <h1 className="max-w-xl text-[34px] font-extrabold leading-[1.08] tracking-tight sm:text-[44px]">
          Save for a goal
        </h1>
        <p className="hero-muted mt-3 max-w-xl text-[15px] leading-6">
          Pick a goal. See how its mix of dollars, gold, and bitcoin did over the past year. Then move risky
          tokens into it with one trade.
        </p>
        <p className="hero-faint mt-7 text-xs font-extrabold uppercase tracking-[0.14em]">
          Money you can put toward goals
        </p>
        <p className="num mt-1.5 text-5xl font-extrabold tracking-tight sm:text-6xl">{formatConvertedMoney(animatedPool, p.currency)}</p>
        <div className="mt-5 flex flex-wrap gap-2.5">
          <span className="num rounded-full px-4 py-2 text-sm font-extrabold" style={{ background: "rgba(46,230,168,0.16)", color: "#5df2b8" }}>
            {p.money(allocation.allocatedTotalUsd)} already counted toward goals
          </span>
          <span className="num rounded-full px-4 py-2 text-sm font-extrabold" style={{ background: "rgba(255,255,255,0.14)", color: "#ffffff" }}>
            {p.money(allocation.unallocatedUsd)} not counted yet
          </span>
          <span className="token-stack flex -space-x-2.5" aria-hidden="true">
            {["USDC", "PAXG", "cbBTC", "SOL"].map((sym) => (
              <span key={sym} className="stack-pop flex rounded-full ring-[3px] ring-[#241a52]">
                <CryptoIcon symbol={sym} size={34} />
              </span>
            ))}
          </span>
        </div>
      </section>

      <section className="card rise-in p-6 sm:p-7" aria-label="How goal money is counted" data-testid="pool-summary">
        <h2 className="text-xl font-extrabold tracking-tight">How goal money is counted</h2>
        {cashCoreUsd !== null ? (
          <>
            <p className="mt-2 max-w-2xl text-sm leading-6" style={{ color: "#b6b0dc" }}>
              Your cash and steadier assets count as one pot of money. Goals take from the pot in the order listed. Each goal takes only what it still needs. No money is counted twice.
            </p>
            <dl className="num mt-5 grid grid-cols-1 gap-4 min-[480px]:grid-cols-3">
              <div>
                <dt className="text-[11px] font-bold uppercase tracking-wide" style={{ color: "#b6b0dc" }}>Money that can count</dt>
                <dd className="mt-1 text-xl font-extrabold sm:text-2xl" data-testid="pool-total">{p.money(allocation.poolUsd)}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-bold uppercase tracking-wide" style={{ color: "#b6b0dc" }}>Counted toward goals</dt>
                <dd className="mt-1 text-xl font-extrabold sm:text-2xl" data-testid="pool-allocated">{p.money(allocation.allocatedTotalUsd)}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-bold uppercase tracking-wide" style={{ color: "#b6b0dc" }}>Not counted yet</dt>
                <dd className="mt-1 text-xl font-extrabold sm:text-2xl" data-testid="pool-unallocated">{p.money(allocation.unallocatedUsd)}</dd>
              </div>
            </dl>
          </>
        ) : (
          <p className="num mt-2 text-sm leading-6" style={{ color: "#b6b0dc" }}>
            No wallet is loaded yet, so the pot is {p.money(0)}. The goals below count only what you typed as already saved. Check a wallet above. Then the pot fills in from its cash and steadier assets.
          </p>
        )}
      </section>

      {deletedGoal && (
        <p className="card feedback-pop flex flex-wrap items-center gap-3 px-5 py-4 text-sm" role="status">
          <span>
            Goal <strong>{deletedGoal.goal.name}</strong> deleted.
          </span>
          <button type="button" data-testid="undo-delete-goal" className="btn-primary px-3 py-1.5 text-xs font-bold" onClick={undoDeleteGoal}>
            Undo
          </button>
          <button type="button" className="btn-ghost px-3 py-1.5 text-xs font-semibold" onClick={() => setDeletedGoal(null)}>
            Keep deleted
          </button>
        </p>
      )}
      {goalsSavedTick && (
        <p className="feedback-pop inline-flex items-center gap-1.5 text-xs font-bold" style={{ color: "#2ee6a8" }} role="status" data-testid="goals-saved">
          <Check size={15} strokeWidth={2.25} /> Goals saved in this browser.
        </p>
      )}
      {p.goals.length === 0 && (
        <section className="card rise-in p-6 text-center" aria-label="No goals yet">
          <h2 className="text-xl font-extrabold tracking-tight">No goals yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6" style={{ color: "#b6b0dc" }}>
            Add your first goal below. Give it a name and a target. Solmark then shows how much your wallet already covers.
          </p>
        </section>
      )}

      <section className="stagger grid gap-4 md:grid-cols-2" aria-label="Savings goals">
        {p.goals.map((goal, goalIndex) => {
          const targetUsd = goalTargetUsd(goal);
          const alloc = allocation.goals[goalIndex];
          const active = selectedGoal?.id === goal.id;
          return (
            <article key={goal.id} data-active={active} className="card goal-card min-w-0 p-6" style={active ? { borderColor: "#7c4dff", boxShadow: "0 0 0 3px rgba(124,77,255,0.35), 0 18px 40px rgba(2,0,24,0.45)" } : undefined}>
              <div className="flex items-start gap-2">
                <span className="icon-chip mt-0.5">
                  <Target size={17} strokeWidth={2} />
                </span>
                <input
                  aria-label="Goal name"
                  className="min-w-0 flex-1 rounded-full border border-transparent bg-transparent px-3 py-1.5 text-[17px] font-extrabold"
                  value={goal.name}
                  onChange={(e) => updateGoal(goal.id, { name: e.target.value })}
                />
                <button
                  type="button"
                  aria-label={`Delete goal ${goal.name}`}
                  className="btn-ghost p-2.5"
                  onClick={() => deleteGoal(goal, goalIndex)}
                >
                  <Trash2 size={15} strokeWidth={2} />
                </button>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <label className="block">
                  <span style={{ color: "#b6b0dc" }}>Target ({goal.currency})</span>
                  <input
                    type="number"
                    min={0}
                    data-testid={`goal-target-${goal.id}`}
                    className="num mt-1.5 w-full min-w-0 rounded-2xl border px-4 py-3 font-bold"
                    style={{ borderColor: "rgba(255,255,255,0.16)" }}
                    value={goal.target}
                    onChange={(e) => updateGoal(goal.id, { target: Number(e.target.value) })}
                  />
                </label>
                <label className="block">
                  <span style={{ color: "#b6b0dc" }}>Already saved (USD)</span>
                  <input
                    type="number"
                    min={0}
                    data-testid={`goal-saved-${goal.id}`}
                    className="num mt-1.5 w-full min-w-0 rounded-2xl border px-4 py-3 font-bold"
                    style={{ borderColor: "rgba(255,255,255,0.16)" }}
                    value={goal.allocatedUsd}
                    onChange={(e) => updateGoal(goal.id, { allocatedUsd: Number(e.target.value) })}
                  />
                </label>
              </div>
              <div
                className="bar-track mt-5 flex h-3 overflow-hidden rounded-full"
                role="img"
                aria-label={`${goal.name} progress ${alloc.percent.toFixed(1)} percent`}
              >
                <div className="bar-fill tex-saved h-full" style={{ width: `${alloc.savedSegmentPct}%` }} />
                <div className="bar-fill tex-wallet h-full" style={{ width: `${alloc.walletSegmentPct}%` }} />
              </div>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold" style={{ color: "#b6b0dc" }}>
                <span className="inline-flex items-center gap-1.5">
                  <span className="tex-saved inline-block h-3 w-3 rounded-full" />
                  Already saved
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="tex-wallet inline-block h-3 w-3 rounded-full" />
                  From your wallet
                </span>
              </p>
              <p className="num mt-2 text-sm leading-6" style={{ color: "#b6b0dc" }} data-testid={`goal-caption-${goal.id}`}>
                Already saved {p.money(alloc.alreadySavedUsd)}. Your wallet adds {p.money(alloc.walletAllocatedUsd)}.
                Total {p.money(alloc.totalUsd)} of {p.money(targetUsd)}. {alloc.percent.toFixed(1)}% there.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <label className="text-sm" style={{ color: "#b6b0dc" }} htmlFor={`strategy-${goal.id}`}>
                  Mix of assets
                </label>
                <select
                  id={`strategy-${goal.id}`}
                  className="rounded-full border px-4 py-2.5 text-sm font-extrabold"
                  style={{ borderColor: "rgba(255,255,255,0.16)" }}
                  value={goal.strategyId}
                  onChange={(e) => updateGoal(goal.id, { strategyId: e.target.value as Goal["strategyId"] })}
                >
                  {STRATEGIES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  data-testid={`select-goal-${goal.id}`}
                  aria-pressed={active}
                  className="chip ml-auto px-4 py-2 text-xs font-extrabold"
                  data-active={active}
                  onClick={() => setSelectedGoalId(goal.id)}
                >
                  {active ? "Selected" : "Select goal"}
                </button>
              </div>
            </article>
          );
        })}
      </section>

      <section className="card rise-in p-6 sm:p-7" aria-label="Add a goal">
        <h2 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
          <span className="icon-chip icon-chip-gold"><PiggyBank size={17} strokeWidth={2} /></span> Add a goal
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            aria-label="New goal name"
            data-testid="new-goal-name"
            className="min-w-[200px] flex-1 rounded-full border px-5 py-3 text-sm font-medium"
            style={{ borderColor: "rgba(255,255,255,0.16)" }}
            placeholder="Goal name, for example Trip to Kyoto"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <input
            aria-label="New goal target"
            data-testid="new-goal-target"
            type="number"
            min={0}
            className="num w-44 rounded-full border px-5 py-3 text-sm font-bold"
            style={{ borderColor: "rgba(255,255,255,0.16)" }}
            placeholder={`Target in ${p.currency}`}
            value={newTarget}
            onChange={(e) => setNewTarget(e.target.value)}
          />
          <button type="button" data-testid="add-goal" className="btn-primary inline-flex items-center gap-1.5 px-6 py-3 text-sm font-extrabold" onClick={addGoal}>
            <Plus size={15} strokeWidth={2.25} /> Add goal
          </button>
        </div>
        {addGoalError && (
          <p className="mt-3 rounded-[20px] px-5 py-3.5 text-sm font-medium" style={{ background: "rgba(255,209,102,0.14)", color: "#ffd166" }} role="alert" data-testid="add-goal-error">
            {addGoalError}
          </p>
        )}
        <p className="mt-3 text-sm leading-6" style={{ color: "#b6b0dc" }}>
          Goals are saved in this browser only. A new goal goes to the end of the list. Goals higher up are counted first.
        </p>
      </section>

      <section className="card rise-in p-6 sm:p-7" aria-label="How this mix did in the past">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-extrabold tracking-tight">
            {strategy.name} mix
          </h2>
          <span className="text-xs" style={{ color: "#b6b0dc" }}>
            {strategy.risk}. Data by CoinGecko API.
          </span>
        </div>
        <p className="mt-1 text-sm leading-6" style={{ color: "#b6b0dc" }}>
          {strategy.description}{" "}
          {strategy.weights.map((w) => `${Math.round(w.weight * 100)}% ${w.symbol}`).join(", ")}.
          {strategy.id === "growth"
            ? " SPYx does not have a full year of prices yet. So this chart uses SOL in its place, and says so here."
            : ""}
        </p>
        <div className="mt-3 flex flex-wrap gap-2" aria-label={`${strategy.name} mix assets`}>
          {strategy.weights.map((w) => (
            <span key={w.symbol} className="legend-chip inline-flex items-center gap-2 px-3.5 py-1.5 text-sm font-extrabold">
              <CryptoIcon symbol={w.symbol} size={22} />
              {w.symbol}
              <span className="num" style={{ color: "#b6b0dc" }}>{Math.round(w.weight * 100)}%</span>
            </span>
          ))}
        </div>
        {p.benchmark && strategySeries ? (
          <div className="mt-4">
            <LineChart
              dates={p.benchmark.series.map((s) => s.date)}
              series={[
                { key: "strategy", label: strategy.name, iconSymbol: strategy.weights[0]?.symbol, color: "#9d7bff", values: strategySeries },
                { key: "gold", label: "Gold (PAXG)", iconSymbol: "PAXG", color: "#ffd166", values: p.benchmark.series.map((s) => s.goldIndex) },
              ]}
              formatValue={(v) => formatPct(v - 100)}
              ariaLabel={`${strategy.name} mix compared with gold, both starting at 100`}
              onRangeChange={(_range, label, pcts) => setStrategyPeriod({ label, pcts })}
            />
            <p className="num mt-3 rounded-[20px] px-5 py-3.5 text-sm font-medium leading-6" style={{ background: "rgba(255,255,255,0.07)", color: "#f5f3ff" }}>
              Change in the {strategyPeriod.label}:{" "}
              <strong style={{ color: (strategyPeriod.pcts.strategy ?? strategyReturn ?? 0) >= 0 ? "#2ee6a8" : "#ff7a90" }}>
                {formatPct(strategyPeriod.pcts.strategy ?? strategyReturn)}
              </strong>
              .
              {selectedGoal
                ? ` If you had put ${p.money(1000)} in at the start, it would be worth ${p.money(1000 * (1 + (strategyPeriod.pcts.strategy ?? strategyReturn ?? 0) / 100))} today.`
                : ""}
            </p>
            <p className="mt-1 text-xs" style={{ color: "#b6b0dc" }}>
              This only shows the past, using real CoinGecko prices. It is not a promise about the future.
            </p>
          </div>
        ) : (
          <div className="mt-4">
            <ErrorCard title="Past prices are not available yet" message={p.benchmarkError ?? "Still loading past prices."} />
          </div>
        )}
      </section>

      <section className="card rise-in p-6 sm:p-7" aria-label="Put money into this goal">
        <h2 className="text-xl font-extrabold tracking-tight">Put money into {selectedGoal ? selectedGoal.name : "your goal"}</h2>
        <p className="mt-1 text-sm leading-6" style={{ color: "#b6b0dc" }}>
          A trade swaps one token for another. Here you trade into dollars, gold, bitcoin, or SOL through Jupiter. Solmark first checks the token can really be sold. It refuses tokens that look hard to sell.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <label className="block text-sm">
            <span className="flex items-center gap-2 font-extrabold">From <CryptoIcon symbol={source.symbol} mint={source.mint} imageUrl={source.imageUrl} size={24} /></span>
            <select
              data-testid="swap-source"
              className="mt-1.5 w-full rounded-2xl border px-4 py-3.5 font-bold"
              style={{ borderColor: "rgba(255,255,255,0.16)" }}
              value={source.mint}
              onChange={(e) => {
                p.setSwapSourceMint(e.target.value);
                setQuote(null);
              }}
            >
              {sourceOptions.map((o) => (
                <option key={o.mint} value={o.mint} disabled={o.lowLiquidity}>
                  {o.symbol}
                  {o.balance !== null ? ` (balance ${formatAmount(o.balance)})` : ""}
                  {o.lowLiquidity ? " (hard to sell)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="font-extrabold">Amount in {source.symbol}</span>
            <input
              data-testid="swap-amount"
              type="number"
              min={0}
              step="any"
              className="num mt-1.5 w-full rounded-2xl border px-4 py-3.5 font-bold"
              style={{ borderColor: "rgba(255,255,255,0.16)" }}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                // A quote is only true for the amount it was asked with.
                // Clear it so a stale price can never be traded on.
                setQuote(null);
                setQuoteError(null);
                setSwapStatus(null);
                setTxSignature(null);
              }}
            />
          </label>
          <label className="block text-sm">
            <span className="flex items-center gap-2 font-extrabold">Into <CryptoIcon symbol={target.symbol} mint={target.mint} size={24} /></span>
            <select
              data-testid="swap-target"
              className="mt-1.5 w-full rounded-2xl border px-4 py-3.5 font-bold"
              style={{ borderColor: "rgba(255,255,255,0.16)" }}
              value={target.mint}
              onChange={(e) => {
                setTargetMint(e.target.value);
                setQuote(null);
              }}
            >
              {TARGET_ASSETS.map((a) => (
                <option key={a.mint} value={a.mint}>
                  {a.symbol}. {a.note}.
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" data-testid="get-quote" className="btn-primary px-7 py-3.5 text-sm font-extrabold" onClick={() => void fetchQuote()} disabled={quoteLoading}>
            {quoteLoading ? "Asking Jupiter" : "See the price now"}
          </button>
          {quote && (
            <p className="num feedback-pop rounded-[20px] px-5 py-3.5 text-sm font-medium" style={{ background: "rgba(46,230,168,0.12)", color: "#5df2b8" }}>
              <span className="inline-flex items-center gap-2">You receive about <CryptoIcon symbol={target.symbol} mint={target.mint} size={22} /> <strong>{outDisplay} {target.symbol}</strong>.</span> Your trade moves the price by {formatPct(Number(quote.priceImpactPct), false)}. Jupiter found this trade through {quote.route}.
            </p>
          )}
        </div>
        {quoteError && (
          <p className="mt-4 rounded-[20px] px-5 py-3.5 text-sm font-medium" style={{ background: "rgba(255,209,102,0.14)", color: "#ffd166" }} role="alert">
            {quoteError}
          </p>
        )}
        <div className="mt-6 rounded-[22px] p-5" style={{ background: "rgba(255,255,255,0.06)" }}>
          {p.connected ? (
            <button
              type="button"
              data-testid="execute-swap"
              className="btn-primary px-7 py-3.5 text-sm font-extrabold"
              disabled={!quote || swapping}
              onClick={() => void executeSwap()}
            >
              {swapping ? "Trading now" : "Trade now and fund this goal"}
            </button>
          ) : (
            <p className="text-sm" style={{ color: "#b6b0dc" }}>
              {quote
                ? "You can look, but not trade yet. The price above is live from Jupiter. Connect a wallet at the top of the page to trade."
                : "You can look, but not trade yet. Tap See the price now for a live Jupiter price. Connect a wallet at the top of the page to trade."}
            </p>
          )}
          {swapStatus && (
            <p className="mt-3 text-sm" aria-live="polite">
              {swapStatus}
              {txSignature && (
                <>
                  {" "}
                  <a className="font-semibold underline" href={`https://solscan.io/tx/${txSignature}`} target="_blank" rel="noreferrer">
                    See the trade on Solscan
                  </a>
                </>
              )}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

function FundView({ goals, address }: { goals: Goal[]; address: string }) {
  const [goalId, setGoalId] = useState("");
  const [recipient, setRecipient] = useState(address);
  const [solAmount, setSolAmount] = useState("0.1");
  const [copied, setCopied] = useState(false);
  const [payload, setPayload] = useState<string | null>(null);
  const [payloadError, setPayloadError] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);
  useEffect(() => {
    setRecipient(address);
  }, [address]);

  const goal = goals.find((g) => g.id === goalId) ?? goals[0];
  const goalName = goal?.name ?? "Savings goal";
  const amount = Number(solAmount);
  const amountValid = Number.isFinite(amount) && amount > 0 && amount <= 1000;
  const amountEntered = solAmount.trim() !== "";
  const recipientTrimmed = recipient.trim();
  const recipientValid = (() => {
    try {
      return new PublicKey(recipientTrimmed).toBase58() === recipientTrimmed;
    } catch {
      return false;
    }
  })();
  const payUrl = `solana:${recipientTrimmed}${amountValid ? `?amount=${amount}&` : "?"}label=Solmark&message=${encodeURIComponent(goalName)}`;
  const blinkUrl = `${origin}/api/actions/fund?to=${encodeURIComponent(recipientTrimmed)}&goal=${encodeURIComponent(goalName)}`;

  function fundChanged() {
    // A payload preview is only true for the goal and address it was
    // fetched with. Clear it whenever either one changes.
    setPayload(null);
    setPayloadError(null);
    setCopied(false);
  }

  async function copyBlink() {
    try {
      await navigator.clipboard.writeText(blinkUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setPayloadError("Copy did not work in this browser. Press and hold the link text, then copy it yourself.");
    }
  }

  async function testPayload() {
    setPayload(null);
    setPayloadError(null);
    try {
      const res = await fetch(blinkUrl);
      const data = (await res.json()) as unknown;
      if (!res.ok) throw new Error("The payment link did not answer. Wait a moment, then try again.");
      setPayload(JSON.stringify(data, null, 2));
    } catch (err) {
      setPayloadError(err instanceof Error ? err.message : "The payment link did not answer. Wait a moment, then try again.");
    }
  }

  return (
    <div className="mt-5 space-y-5">
      <section className="hero-navy rise-in p-6 sm:p-9" aria-label="Share a funding link">
        <span className="moon-wrap" aria-hidden="true" data-testid="moon"><span className="moon" /><span className="moon-cloud" /></span><span className="shooting-star" aria-hidden="true" /><span className="orbit-satellite" aria-hidden="true"><span className="orbit-satellite-dot" /></span>
        <h1 className="max-w-xl text-[34px] font-extrabold leading-[1.08] tracking-tight sm:text-[44px]">
          Share a link. Get SOL for your goal.
        </h1>
        <p className="hero-muted mt-3 max-w-xl text-[15px] leading-6">
          Share the QR code or the link. Whoever pays sends SOL straight to your wallet, for this goal.
        </p>
        <p className="hero-faint mt-7 text-xs font-extrabold uppercase tracking-[0.14em]">Money goes to</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-3">
          <p className="text-4xl font-extrabold tracking-tight sm:text-5xl">{goalName}</p>
          <span key={amountValid ? amount : "any"} className="num pop-in inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-extrabold" style={{ background: "rgba(255,255,255,0.14)", color: "#ffffff" }}>
            <CryptoIcon symbol="SOL" size={22} /> {amountValid ? `${amount} SOL` : "Any amount"}
          </span>
        </div>
      </section>

      <section className="card rise-in p-6 sm:p-7" aria-label="Funding link settings">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-sm">
            <span className="font-extrabold">Goal</span>
            <select
              data-testid="fund-goal"
              className="mt-1.5 w-full rounded-2xl border px-4 py-3.5 font-bold"
              style={{ borderColor: "rgba(255,255,255,0.16)" }}
              value={goal?.id ?? ""}
              onChange={(e) => {
                setGoalId(e.target.value);
                fundChanged();
              }}
            >
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm sm:col-span-1">
            <span className="font-extrabold">Your wallet address</span>
            <input
              data-testid="fund-recipient"
              className="num mt-1.5 w-full rounded-2xl border px-4 py-3.5 text-xs font-medium"
              style={{ borderColor: "rgba(255,255,255,0.16)" }}
              value={recipient}
              aria-invalid={!recipientValid}
              onChange={(e) => {
                setRecipient(e.target.value);
                fundChanged();
              }}
            />
            <span className="mt-1.5 block text-[13px] leading-5" style={{ color: recipientValid ? "#b6b0dc" : "#ffd166" }} role={recipientValid ? undefined : "alert"}>
              {recipientValid
                ? "The SOL goes to this wallet. Use your own address, not a sample wallet."
                : "That is not a valid Solana address. Paste your full wallet address. The QR code and link stay off until it is right."}
            </span>
          </label>
          <label className="block text-sm">
            <span className="flex items-center gap-2 font-extrabold">Amount to suggest, in SOL <CryptoIcon symbol="SOL" size={24} /></span>
            <input
              data-testid="fund-amount"
              type="number"
              min={0}
              step="any"
              className="num mt-1.5 w-full rounded-2xl border px-4 py-3.5 font-bold"
              style={{ borderColor: "rgba(255,255,255,0.16)" }}
              value={solAmount}
              aria-invalid={amountEntered && !amountValid}
              onChange={(e) => setSolAmount(e.target.value)}
            />
            {amountEntered && !amountValid && (
              <span className="mt-1.5 block text-[13px] leading-5" style={{ color: "#ffd166" }} role="alert">
                Type an amount above zero and under 1,000 SOL, or leave it empty for any amount.
              </span>
            )}
          </label>
        </div>
      </section>

      <section className="stagger grid gap-5 md:grid-cols-2" aria-label="Share options">
        <div className="card rise-in min-w-0 p-6 text-center sm:p-7">
          <h2 className="flex items-center justify-center gap-2.5 text-xl font-extrabold tracking-tight"><CryptoIcon symbol="SOL" size={28} /> QR code to get paid in SOL</h2>
          <p className="mt-1 text-sm" style={{ color: "#b6b0dc" }}>
            Scan with any Solana wallet. The SOL goes to your wallet for {goalName}.
          </p>
          {recipientValid ? (
            <>
              <div
                className="mx-auto mt-6 w-fit rounded-[26px] p-5"
                style={{ background: "#ffffff", boxShadow: "0 18px 44px rgba(2,0,24,0.5)" }}
                data-testid="pay-qr"
              >
                <QRCodeSVG value={payUrl} size={232} marginSize={4} fgColor="#171038" bgColor="#FFFFFF" />
              </div>
              <p className="num mt-4 break-all text-xs" style={{ color: "#b6b0dc" }}>
                {payUrl}
              </p>
            </>
          ) : (
            <p className="mx-auto mt-6 max-w-sm rounded-[20px] px-5 py-4 text-sm font-medium" style={{ background: "rgba(255,209,102,0.14)", color: "#ffd166" }} role="alert" data-testid="pay-qr-off">
              The QR code is off. Paste a valid Solana wallet address above and it comes back.
            </p>
          )}
        </div>

        <div className="card rise-in min-w-0 p-6 sm:p-7">
          <h2 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
            <span className="icon-chip"><Link2 size={17} strokeWidth={2} /></span> Payment link, also called a Blink
          </h2>
          <p className="mt-1 text-sm leading-6" style={{ color: "#b6b0dc" }}>
            A Blink is a link that becomes a payment button inside wallets and social apps. People pick 0.1 SOL, 0.5 SOL, or their own amount. Then they approve in their own wallet.
          </p>
          <p className="num mt-5 break-all rounded-[20px] px-5 py-4 text-xs font-medium leading-5" style={{ background: "rgba(255,255,255,0.07)", color: "#cfc9f2" }} data-testid="blink-url">
            {recipientValid ? blinkUrl : "The payment link is off until the wallet address above is valid."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" data-testid="copy-blink" className="btn-primary inline-flex items-center gap-1.5 px-6 py-3 text-sm font-extrabold" disabled={!recipientValid} onClick={() => void copyBlink()}>
              <span className={copied ? "copy-morph" : "inline-flex items-center gap-1.5"}>
                {copied ? <Check size={15} strokeWidth={2.5} /> : <Copy size={15} strokeWidth={2.25} />}
                {copied ? "Copied" : "Copy link"}
              </span>
            </button>
            <button type="button" data-testid="test-blink" className="btn-ghost px-6 py-3 text-sm font-extrabold" disabled={!recipientValid} onClick={() => void testPayload()}>
              Check what this link shows
            </button>
          </div>
          {payloadError && (
            <p className="mt-4 rounded-[20px] px-5 py-3.5 text-sm font-medium" style={{ background: "rgba(255,209,102,0.14)", color: "#ffd166" }} role="alert">
              {payloadError}
            </p>
          )}
          {payload && (
            <pre data-testid="blink-payload" className="num feedback-pop mt-4 max-h-72 max-w-full overflow-auto whitespace-pre-wrap break-all rounded-[20px] p-5 text-xs leading-5" style={{ background: "rgba(10,8,40,0.85)", color: "#e6e1ff" }}>
              {payload}
            </pre>
          )}
        </div>
      </section>
    </div>
  );
}
