import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { GameProvider } from '@/context/GameContext';
import './globals.css';

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains-mono',
  subsets: ['latin'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'DevRig — 2D PC Hardware & Architecture Studio',
  description:
    'Select real-world PC hardware within budget, assemble an interactive 2D rig on the workbench, and pass BIOS POST.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-[#080B10] font-sans text-slate-100 antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        <GameProvider>{children}</GameProvider>
      </body>
    </html>
  );
}
