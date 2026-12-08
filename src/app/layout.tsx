import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AnantaProvider } from "@/context/ananta-context";
import { AppShell } from "@/components/AppShell";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Ananta — Unified Media, Social & AI Signal Intelligence",
  description:
    "Bringing media, social, and AI signals together across teams and workflows.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans bg-[#F8FAFC] text-slate-900">
        <AnantaProvider>
          <AppShell>{children}</AppShell>
        </AnantaProvider>
      </body>
    </html>
  );
}
