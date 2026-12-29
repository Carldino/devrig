'use client';

import { useEffect, useState } from 'react';
import { Header, type ActiveTab } from '@/components/Header';
import { Missions } from '@/components/Missions';
import { Shop } from '@/components/Shop';
import { Workbench } from '@/components/Workbench';
import { useGameStore } from '@/store/useGameStore';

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
        ) : (
          <Workbench
            onOpenShop={() => setActiveTab('shop')}
            onOpenMissions={() => setActiveTab('missions')}
          />
        )}
      </main>
    </div>
  );
}
