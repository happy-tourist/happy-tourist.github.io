import { defineBoot } from '#q-app';
import { Vue3DriverPlugin } from '@gfmois/vue3-driver';
import 'driver.js/dist/driver.css';

import type { DriveStep, HookOpts } from 'driver.js';

import { getActiveDriverScope, setActiveDriverScope } from '@/lib/activeDriverScope';
import {
  runGameTourDestroyCleanup,
  runGameTourOverlayAdvance,
} from '@/lib/gameOnboardingTourBridge';
import { useGameOnboardingStore } from '@/stores/gameOnboarding';
import { useLobbyOnboardingStore } from '@/stores/lobbyOnboarding';

export default defineBoot(({ app }) => {
  // i18n boots before driver (quasar.config.ts) — RU chrome via catalog (SC-ONBOARD-11 / D8).
  // Static RU fallbacks if $t missing / returns the raw key (design D8).
  const chromeFallback = {
    next: 'Далее',
    prev: 'Назад',
    done: 'Готово',
  } as const;

  const tChrome = (key: string, fallback: string) => {
    try {
      const raw = app.config.globalProperties.$t?.(key);
      const value = typeof raw === 'string' ? raw : '';
      return value && value !== key ? value : fallback;
    } catch {
      return fallback;
    }
  };

  app.use(Vue3DriverPlugin, {
    defaultScope: 'lobby',
    nextBtnText: tChrome('lobby.onboarding.next', chromeFallback.next),
    prevBtnText: tChrome('lobby.onboarding.prev', chromeFallback.prev),
    doneBtnText: tChrome('lobby.onboarding.done', chromeFallback.done),
    // Game: overlay click = Далее (not abort + restart). Lobby: keep close.
    overlayClickBehavior: (
      _el: Element | undefined,
      _step: DriveStep,
      opts: HookOpts,
    ) => {
      if (getActiveDriverScope() === 'game') {
        runGameTourOverlayAdvance(opts.driver);
        return;
      }
      opts.driver.destroy();
    },
    // Plugin does not pass scope — route by session flag (design D2).
    // Lobby: mark active hint when still set. Game: X/Esc ≠ markBundleDone.
    onDestroyed: () => {
      const scope = getActiveDriverScope();
      setActiveDriverScope(null);
      if (scope === 'game') {
        // X / Esc (and destroy without GamePage abort) — clear pause (SC-GAMEON-15 / D2).
        useGameOnboardingStore().onTourDestroyed();
        runGameTourDestroyCleanup();
        return;
      }
      if (scope === 'lobby') {
        useLobbyOnboardingStore().onTourDestroyed();
      }
    },
  });
});
