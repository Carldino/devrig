import { create } from 'zustand';
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from 'zustand/middleware';
import { resolvePresetParts } from '@/lib/levelValidator';
import type { HardwarePart, PartCategory } from '@/types/hardware';
import type { Level } from '@/types/level';

export const INITIAL_BUDGET = 1000;

export type InstalledParts = Record<PartCategory, HardwarePart | null>;

export function createEmptyInstalledParts(): InstalledParts {
  return {
    cpu: null,
    cooler: null,
    motherboard: null,
    ram: null,
    gpu: null,
    storage: null,
    psu: null,
    case: null,
  };
}

interface MissionSessionSlice {
  activeMission: Level | null;
  startingBudget: number;
  budget: number;
  inventory: HardwarePart[];
  installedParts: InstalledParts;
}

function buildFreeSession(): MissionSessionSlice {
  return {
    activeMission: null,
    startingBudget: INITIAL_BUDGET,
    budget: INITIAL_BUDGET,
    inventory: [],
    installedParts: createEmptyInstalledParts(),
  };
}

function buildMissionSession(mission: Level): MissionSessionSlice {
  if (mission.mode === 'troubleshoot' && mission.presetParts) {
    const { inventory, installedParts } = resolvePresetParts(
      mission.presetParts,
    );
    return {
      activeMission: mission,
      startingBudget: mission.startingBudget,
      budget: mission.startingBudget,
      inventory,
      installedParts,
    };
  }

  return {
    activeMission: mission,
    startingBudget: mission.startingBudget,
    budget: mission.startingBudget,
    inventory: [],
    installedParts: createEmptyInstalledParts(),
  };
}

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

export interface GameStoreState {
  activeMission: Level | null;
  startingBudget: number;
  budget: number;
  inventory: HardwarePart[];
  installedParts: InstalledParts;
  completedMissions: string[];
  sfxEnabled: boolean;

  buyPart: (part: HardwarePart) => void;
  sellPart: (partId: string) => void;
  installPart: (part: HardwarePart) => void;
  uninstallPart: (category: PartCategory) => void;
  loadMission: (mission: Level | null) => void;
  startFreeBuild: () => void;
  completeMission: (missionId: string) => void;
  toggleSfx: () => boolean;
  setSfxEnabled: (enabled: boolean) => void;
  resetGame: () => void;
}

type PersistedGameSlice = Pick<
  GameStoreState,
  'completedMissions' | 'sfxEnabled'
>;

export const useGameStore = create<GameStoreState>()(
  persist(
    (set, get) => ({
      ...buildFreeSession(),
      completedMissions: [],
      sfxEnabled: true,

      buyPart: (part) =>
        set((state) => {
          if (state.budget < part.price) {
            return state;
          }
          return {
            budget: state.budget - part.price,
            inventory: [...state.inventory, part],
          };
        }),

      sellPart: (partId) =>
        set((state) => {
          const targetIndex = state.inventory.findIndex(
            (item) => item.id === partId,
          );
          if (targetIndex === -1) {
            return state;
          }

          const soldPart = state.inventory[targetIndex];
          const nextInventory = [
            ...state.inventory.slice(0, targetIndex),
            ...state.inventory.slice(targetIndex + 1),
          ];

          const hasRemainingCopy = nextInventory.some(
            (item) => item.id === soldPart.id,
          );
          const isCurrentlyInstalled =
            state.installedParts[soldPart.category]?.id === soldPart.id;

          const nextInstalledParts =
            isCurrentlyInstalled && !hasRemainingCopy
              ? {
                  ...state.installedParts,
                  [soldPart.category]: null,
                }
              : state.installedParts;

          return {
            budget: state.budget + soldPart.price,
            inventory: nextInventory,
            installedParts: nextInstalledParts,
          };
        }),

      installPart: (part) =>
        set((state) => {
          const isOwned = state.inventory.some((item) => item.id === part.id);
          if (!isOwned) {
            return state;
          }
          return {
            installedParts: {
              ...state.installedParts,
              [part.category]: part,
            },
          };
        }),

      uninstallPart: (category) =>
        set((state) => {
          if (!state.installedParts[category]) {
            return state;
          }
          return {
            installedParts: {
              ...state.installedParts,
              [category]: null,
            },
          };
        }),

      loadMission: (mission) =>
        set(() => (mission ? buildMissionSession(mission) : buildFreeSession())),

      startFreeBuild: () => set(() => buildFreeSession()),

      completeMission: (missionId) =>
        set((state) => {
          if (state.completedMissions.includes(missionId)) {
            return state;
          }
          return {
            completedMissions: [...state.completedMissions, missionId],
          };
        }),

      toggleSfx: () => {
        const next = !get().sfxEnabled;
        set({ sfxEnabled: next });
        return next;
      },

      setSfxEnabled: (enabled) => set({ sfxEnabled: enabled }),

      resetGame: () =>
        set((state) =>
          state.activeMission
            ? buildMissionSession(state.activeMission)
            : buildFreeSession(),
        ),
    }),
    {
      name: 'devrig-game-store-v1',
      storage: createJSONStorage(() =>
        typeof window !== 'undefined' ? window.localStorage : noopStorage,
      ),
      partialize: (state): PersistedGameSlice => ({
        completedMissions: state.completedMissions,
        sfxEnabled: state.sfxEnabled,
      }),
      skipHydration: true,
    },
  ),
);
