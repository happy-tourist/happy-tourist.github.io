import { config } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, vi } from 'vitest';

const driverMocks = vi.hoisted(() => ({
  start: vi.fn(),
  refresh: vi.fn(),
  clear: vi.fn(),
}));

/** Driver.js overlay is flaky in jsdom — mock composable; assert start/refresh/clear. */
vi.mock('@gfmois/vue3-driver', () => ({
  useDriver: () => driverMocks,
  Vue3DriverPlugin: { install: () => undefined },
}));

beforeEach(() => {
  // Game tests often stub localStorage without Storage.clear; restore real
  // Storage so device prefs (theme / lobby `doneHints`) stay isolated.
  vi.unstubAllGlobals();
  localStorage.clear();
  setActivePinia(createPinia());
  driverMocks.start.mockClear();
  driverMocks.refresh.mockClear();
  driverMocks.clear.mockClear();
});

config.global.mocks = {
  ...config.global.mocks,
  $t: (key: string) => key,
};

config.global.directives = {
  ...config.global.directives,
  'driver-step': {
    mounted() {},
    updated() {},
    unmounted() {},
  },
};

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>();
  return {
    ...actual,
    useI18n: () => ({
      t: (key: string) => key,
      te: () => true,
      locale: { value: 'ru-RU' },
    }),
  };
});

/** Do not boot a live Colyseus client in unit tests. */
vi.mock('@/boot/colyseus', () => ({
  client: {
    auth: {
      token: null as string | null,
      onChange: vi.fn(),
      register: vi.fn(),
      login: vi.fn(),
      logout: vi.fn(),
      getUserData: vi.fn(),
      registerWithEmailAndPassword: vi.fn(),
      signInAnonymously: vi.fn(),
      signInWithEmailAndPassword: vi.fn(),
      signInWithProvider: vi.fn(),
      sendPasswordResetEmail: vi.fn(),
    },
    http: {
      get: vi.fn(),
      post: vi.fn(),
      put: vi.fn(),
      del: vi.fn(),
    },
    joinOrCreate: vi.fn(),
    joinById: vi.fn(),
    create: vi.fn(),
  },
  default: vi.fn(),
}));
