'use client';

import { useState } from 'react';
import { Header, type ActiveTab } from '@/components/Header';
import { Missions } from '@/components/Missions';
import { Shop } from '@/components/Shop';
import { Workbench } from '@/components/Workbench';

export default function Home() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('missions');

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
