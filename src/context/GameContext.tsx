'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useReducer,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { resolvePresetParts } from '@/lib/levelValidator';
import type { HardwarePart, PartCategory } from '@/types/hardware';
import type { Level } from '@/types/level';

export const INITIAL_BUDGET = 1000;

const COMPLETED_LEVELS_STORAGE_KEY = 'devrig_completed_levels_v1';
const COMPLETED_LEVELS_EVENT = 'devrig-completed-levels-change';
const EMPTY_COMPLETED_IDS: string[] = [];

let cachedRawStorage: string | null = null;
let cachedParsedIds: string[] = EMPTY_COMPLETED_IDS;

function readCompletedLevelIds(): string[] {
  if (typeof window === 'undefined') {
    return EMPTY_COMPLETED_IDS;
  }
  try {
    const raw = window.localStorage.getItem(COMPLETED_LEVELS_STORAGE_KEY);
    if (raw === cachedRawStorage) {
      return cachedParsedIds;
    }
    cachedRawStorage = raw;
    if (!raw) {
      cachedParsedIds = EMPTY_COMPLETED_IDS;
      return cachedParsedIds;
    }
    const parsed: unknown = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.every((item): item is string => typeof item === 'string')
    ) {
      cachedParsedIds = parsed;
      return cachedParsedIds;
    }
  } catch {
    // Ignore malformed or unavailable localStorage
  }
  cachedParsedIds = EMPTY_COMPLETED_IDS;
  return cachedParsedIds;
}

function subscribeCompletedLevels(callback: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === COMPLETED_LEVELS_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(COMPLETED_LEVELS_EVENT, callback);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(COMPLETED_LEVELS_EVENT, callback);
  };
}

function writeCompletedLevelIds(ids: string[]): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const serialized = JSON.stringify(ids);
    window.localStorage.setItem(COMPLETED_LEVELS_STORAGE_KEY, serialized);
    cachedRawStorage = serialized;
    cachedParsedIds = ids;
    window.dispatchEvent(new Event(COMPLETED_LEVELS_EVENT));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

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

interface GameState {
  activeLevel: Level | null;
  startingBudget: number;
  budget: number;
  inventory: HardwarePart[];
  installedParts: InstalledParts;
}

type GameAction =
  | { type: 'BUY_PART'; part: HardwarePart }
  | { type: 'SELL_PART'; partId: string }
  | { type: 'INSTALL_PART'; part: HardwarePart }
  | { type: 'UNINSTALL_PART'; category: PartCategory }
  | { type: 'START_LEVEL'; level: Level }
  | { type: 'START_FREE_BUILD' }
  | { type: 'RESET_GAME' };

function createFreeBuildState(): GameState {
  return {
    activeLevel: null,
    startingBudget: INITIAL_BUDGET,
    budget: INITIAL_BUDGET,
    inventory: [],
    installedParts: createEmptyInstalledParts(),
  };
}

function createLevelState(level: Level): GameState {
  if (level.mode === 'troubleshoot' && level.presetParts) {
    const { inventory, installedParts } = resolvePresetParts(level.presetParts);
    return {
      activeLevel: level,
      startingBudget: level.startingBudget,
      budget: level.startingBudget,
      inventory,
      installedParts,
    };
  }

  return {
    activeLevel: level,
    startingBudget: level.startingBudget,
    budget: level.startingBudget,
    inventory: [],
    installedParts: createEmptyInstalledParts(),
  };
}

function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'BUY_PART': {
      const { part } = action;
      if (state.budget < part.price) {
        return state;
      }

      return {
        ...state,
        budget: state.budget - part.price,
        inventory: [...state.inventory, part],
      };
    }

    case 'SELL_PART': {
      const targetIndex = state.inventory.findIndex(
        (item) => item.id === action.partId,
      );
      if (targetIndex === -1) {
        return state;
      }

      const soldPart = state.inventory[targetIndex];
      const nextInventory = [
        ...state.inventory.slice(0, targetIndex),
        ...state.inventory.slice(targetIndex + 1),
      ];

      // If the sold part is currently installed and no duplicate copy remains
      // in inventory, remove it from its workbench slot as well.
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
        ...state,
        budget: state.budget + soldPart.price,
        inventory: nextInventory,
        installedParts: nextInstalledParts,
      };
    }

    case 'INSTALL_PART': {
      const { part } = action;
      const isOwned = state.inventory.some((item) => item.id === part.id);
      if (!isOwned) {
        return state;
      }

      return {
        ...state,
        installedParts: {
          ...state.installedParts,
          [part.category]: part,
        },
      };
    }

    case 'UNINSTALL_PART': {
      if (!state.installedParts[action.category]) {
        return state;
      }

      return {
        ...state,
        installedParts: {
          ...state.installedParts,
          [action.category]: null,
        },
      };
    }

    case 'START_LEVEL': {
      return createLevelState(action.level);
    }

    case 'START_FREE_BUILD': {
      return createFreeBuildState();
    }

    case 'RESET_GAME': {
      return state.activeLevel
        ? createLevelState(state.activeLevel)
        : createFreeBuildState();
    }

    default: {
      return state;
    }
  }
}

export interface GameContextValue {
  activeLevel: Level | null;
  startingBudget: number;
  budget: number;
  inventory: HardwarePart[];
  installedParts: InstalledParts;
  completedLevelIds: string[];
  buyPart: (part: HardwarePart) => void;
  sellPart: (partId: string) => void;
  installPart: (part: HardwarePart) => void;
  uninstallPart: (category: PartCategory) => void;
  startLevel: (level: Level) => void;
  startFreeBuild: () => void;
  markLevelCompleted: (levelId: string) => void;
  resetGame: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(
    gameReducer,
    undefined,
    createFreeBuildState,
  );

  const completedLevelIds = useSyncExternalStore(
    subscribeCompletedLevels,
    readCompletedLevelIds,
    () => EMPTY_COMPLETED_IDS,
  );

  const buyPart = useCallback((part: HardwarePart) => {
    dispatch({ type: 'BUY_PART', part });
  }, []);

  const sellPart = useCallback((partId: string) => {
    dispatch({ type: 'SELL_PART', partId });
  }, []);

  const installPart = useCallback((part: HardwarePart) => {
    dispatch({ type: 'INSTALL_PART', part });
  }, []);

  const uninstallPart = useCallback((category: PartCategory) => {
    dispatch({ type: 'UNINSTALL_PART', category });
  }, []);

  const startLevel = useCallback((level: Level) => {
    dispatch({ type: 'START_LEVEL', level });
  }, []);

  const startFreeBuild = useCallback(() => {
    dispatch({ type: 'START_FREE_BUILD' });
  }, []);

  const markLevelCompleted = useCallback((levelId: string) => {
    const current = readCompletedLevelIds();
    if (current.includes(levelId)) {
      return;
    }
    writeCompletedLevelIds([...current, levelId]);
  }, []);

  const resetGame = useCallback(() => {
    dispatch({ type: 'RESET_GAME' });
  }, []);

  const value = useMemo<GameContextValue>(
    () => ({
      activeLevel: state.activeLevel,
      startingBudget: state.startingBudget,
      budget: state.budget,
      inventory: state.inventory,
      installedParts: state.installedParts,
      completedLevelIds,
      buyPart,
      sellPart,
      installPart,
      uninstallPart,
      startLevel,
      startFreeBuild,
      markLevelCompleted,
      resetGame,
    }),
    [
      state.activeLevel,
      state.startingBudget,
      state.budget,
      state.inventory,
      state.installedParts,
      completedLevelIds,
      buyPart,
      sellPart,
      installPart,
      uninstallPart,
      startLevel,
      startFreeBuild,
      markLevelCompleted,
      resetGame,
    ],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error('useGame must be used within a GameProvider');
  }
  return context;
}
