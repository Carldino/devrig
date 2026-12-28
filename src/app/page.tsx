'use client';

import { useState } from 'react';
import { Header, type ActiveTab } from '@/components/Header';
import { Shop } from '@/components/Shop';
import { Workbench } from '@/components/Workbench';

export default function Home() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('shop');

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0D10]">
      <Header activeTab={activeTab} onTabChange={setActiveTab} />
      <main className="flex-1">
        {activeTab === 'shop' ? (
          <Shop />
        ) : (
          <Workbench onOpenShop={() => setActiveTab('shop')} />
        )}
      </main>
    </div>
  );
}
