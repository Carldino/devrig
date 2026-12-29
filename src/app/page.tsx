'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { Header, type ActiveTab } from '@/components/Header';
import { Missions } from '@/components/Missions';
import { Shop } from '@/components/Shop';
import { Workbench } from '@/components/Workbench';
import { useGameStore } from '@/store/useGameStore';

const NetworkLab = dynamic(() => import('@/components/NetworkLab'), {
  ssr: false,
  loading: () => (
    <section className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="studio-panel rounded-2xl p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="h-7 w-56 animate-pulse rounded-lg bg-slate-800/80" />
          <div className="h-7 w-44 animate-pulse rounded-lg bg-slate-800/60" />
        </div>
        <div className="studio-inset flex aspect-[3/2] w-full max-w-[1020px] mx-auto flex-col items-center justify-center gap-3 rounded-xl bg-[#090d14]">
          <span className="h-3 w-3 animate-ping rounded-full bg-emerald-400" />
          <p className="font-mono text-xs tracking-wider text-slate-400 uppercase">
            Initializing 2D Network Engineering Lab...
          </p>
        </div>
      </div>
    </section>
  ),
});

export default function Home() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('missions');

  useEffect(() => {
    void useGameStore.persist.rehydrate();
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <Header activeTab={activeTab} onTabChange={setActiveTab} />
      <main className="flex-1">
        {activeTab === 'missions' ? (
          <Missions
            onSelectShop={() => setActiveTab('shop')}
            onSelectWorkbench={() => setActiveTab('workbench')}
          />
        ) : activeTab === 'shop' ? (
          <Shop onOpenMissions={() => setActiveTab('missions')} />
        ) : activeTab === 'workbench' ? (
          <Workbench
            onOpenShop={() => setActiveTab('shop')}
            onOpenMissions={() => setActiveTab('missions')}
          />
        ) : (
          <NetworkLab onOpenWorkbench={() => setActiveTab('workbench')} />
        )}
      </main>
    </div>
  );
}
