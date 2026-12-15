import type { Metadata } from "next";
import { Inter } from "next/font/google";
import SolanaProvider from "@/components/SolanaProvider";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: "Solmark. Your Solana money, measured against the mark",
  description:
    "See what your Solana wallet is worth in your own currency, compare long tail tokens with gold, bitcoin, and SOL, and save into verified real assets. Data by CoinGecko API.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <SolanaProvider>{children}</SolanaProvider>
      </body>
    </html>
  );
}
