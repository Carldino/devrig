'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useReducer,
  type ReactNode,
} from 'react';
import type { HardwarePart, PartCategory } from '@/types/hardware';

export const INITIAL_BUDGET = 1000;

export type InstalledParts = Record<PartCategory, HardwarePart | null>;

export function createEmptyInstalledParts(): InstalledParts {
  return {
    cpu: null,
    motherboard: null,
    ram: null,
    gpu: null,
    storage: null,
    psu: null,
    case: null,
  };
}

interface GameState {
  budget: number;
  inventory: HardwarePart[];
  installedParts: InstalledParts;
}

type GameAction =
  | { type: 'BUY_PART'; part: HardwarePart }
  | { type: 'SELL_PART'; partId: string }
  | { type: 'INSTALL_PART'; part: HardwarePart }
  | { type: 'UNINSTALL_PART'; category: PartCategory }
  | { type: 'RESET_GAME' };

function createInitialState(): GameState {
  return {
    budget: INITIAL_BUDGET,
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

    case 'RESET_GAME': {
      return createInitialState();
    }

    default: {
      return state;
    }
  }
}

export interface GameContextValue {
  budget: number;
  inventory: HardwarePart[];
  installedParts: InstalledParts;
  buyPart: (part: HardwarePart) => void;
  sellPart: (partId: string) => void;
  installPart: (part: HardwarePart) => void;
  uninstallPart: (category: PartCategory) => void;
  resetGame: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(gameReducer, undefined, createInitialState);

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

  const resetGame = useCallback(() => {
    dispatch({ type: 'RESET_GAME' });
  }, []);

  const value = useMemo<GameContextValue>(
    () => ({
      budget: state.budget,
      inventory: state.inventory,
      installedParts: state.installedParts,
      buyPart,
      sellPart,
      installPart,
      uninstallPart,
      resetGame,
    }),
    [
      state.budget,
      state.inventory,
      state.installedParts,
      buyPart,
      sellPart,
      installPart,
      uninstallPart,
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
