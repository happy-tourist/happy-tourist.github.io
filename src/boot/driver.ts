import { defineBoot } from '#q-app';
import { Vue3DriverPlugin } from '@gfmois/vue3-driver';
import 'driver.js/dist/driver.css';

import { useLobbyOnboardingStore } from '@/stores/lobbyOnboarding';

export default defineBoot(({ app }) => {
  app.use(Vue3DriverPlugin, {
    defaultScope: 'lobby',
    // Any tour close/finish → device completed (SC-ONBOARD-04 / design D3).
    onDestroyed: () => {
      useLobbyOnboardingStore().onTourDestroyed();
    },
  });
});
