import { defineBoot } from '#q-app';
import { Vue3DriverPlugin } from '@gfmois/vue3-driver';
import 'driver.js/dist/driver.css';

import { getActiveDriverScope, setActiveDriverScope } from '@/lib/activeDriverScope';
import { runGameTourDestroyCleanup } from '@/lib/gameOnboardingTourBridge';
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
    // Plugin does not pass scope — route by session flag (design D2).
    // Lobby: mark active hint when still set. Game: mid-dismiss ≠ markBundleDone.
    onDestroyed: () => {
      const scope = getActiveDriverScope();
      setActiveDriverScope(null);
      if (scope === 'game') {
        // Mid-dismiss via overlay/Esc often skips popover onCloseClick — still
        // clear store + GamePage pause/drive state (SC-GAMEON-15 / D2).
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
