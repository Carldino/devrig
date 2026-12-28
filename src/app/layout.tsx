import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { GameProvider } from '@/context/GameContext';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'DevRig v0.1 — PC Hardware Learning Lab',
  description:
    'Build a compatible PC within a $1,000 budget, assemble it on a 2D workbench, and pass BIOS POST.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-[#0B0D10] text-zinc-100 selection:bg-emerald-500/30 selection:text-emerald-200">
        <GameProvider>{children}</GameProvider>
      </body>
    </html>
  );
}
