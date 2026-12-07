<template>
  <q-layout view="hHh lpR fFf" class="app-page-bg">
    <q-header bordered>
      <q-toolbar class="app-header-toolbar">
        <button
          type="button"
          class="brand-logo-control"
          data-test-id="brand-logo"
          :aria-label="brandLogoAria"
          @click="onBrandLogoClick"
        >
          <img :src="brandLogoUrl" alt="" class="brand-logo" />
        </button>

        <!-- SC-BRAND-11/12: section links right of logo (hidden on Game / auth) -->
        <div
          v-if="showSectionNav && !isNarrow"
          class="row items-center q-gutter-xs q-ml-sm"
          data-test-id="header-sections"
        >
          <q-btn
            flat
            dense
            :label="t('header.packs')"
            :to="{ name: 'content-catalog' }"
            data-test-id="header-packs"
          />
          <q-btn
            flat
            dense
            :label="t('header.maps')"
            :to="{ name: 'content-maps' }"
            data-test-id="header-maps"
          />
          <q-btn
            flat
            dense
            :label="t('header.support')"
            :to="{ name: 'support' }"
            data-test-id="header-support"
          />
          <q-btn
            v-if="auth.isStaff"
            flat
            dense
            :label="t('header.moderation')"
            :to="{ name: 'content-staff' }"
            data-test-id="header-moderation"
          />
        </div>

        <q-space />
        <!-- D5 / SC-PRESENCE-75: status + list as one centered group (list immediately right of status). -->
        <div
          v-if="isGameRoute"
          class="row items-center justify-center no-wrap q-gutter-xs"
          data-test-id="game-status-group"
        >
          <div
            class="text-subtitle1 text-center"
            :class="statusFlashClass"
            data-test-id="game-status"
            aria-live="polite"
          >
            {{ statusLabel }}
          </div>
          <q-btn
            v-if="showStandingsControl"
            flat
            round
            dense
            icon="list"
            data-test-id="header-standings"
            :aria-label="t('game.standingsOpenAria')"
            @click="standingsOpen = true"
          />
        </div>
        <q-space />

        <!-- SC-BRAND-13 wide: Acc / Theme / Logout in toolbar; SC-BRAND-19 narrow: fold into burger -->
        <q-btn
          v-if="showAccountNav && !foldChromeIntoBurger"
          flat
          round
          dense
          icon="manage_accounts"
          data-test-id="header-account"
          :aria-label="t('auth.accountNavAria')"
          :to="{ name: 'account' }"
        />
        <q-btn
          v-if="!foldChromeIntoBurger"
          flat
          round
          dense
          data-test-id="header-theme"
          :icon="$q.dark.isActive ? 'light_mode' : 'dark_mode'"
          :aria-label="t('header.theme')"
          @click="onToggleTheme"
        />
        <q-btn
          v-if="isGameRoute"
          flat
          round
          dense
          icon="exit_to_app"
          data-test-id="header-game-leave"
          :aria-label="t('game.leave')"
          @click="onExitClick"
        />
        <q-btn
          v-else-if="showSessionLogout && !foldChromeIntoBurger"
          flat
          round
          dense
          icon="logout"
          data-test-id="header-logout"
          :aria-label="t('auth.logout')"
          @click="onSessionLogout"
        />

        <!-- SC-BRAND-14/19: narrow section burger rightmost; Acc/Theme/Logout inside -->
        <q-btn
          v-if="showSectionNav && isNarrow"
          flat
          dense
          round
          icon="menu"
          data-test-id="header-burger"
          :aria-label="t('header.menu')"
        >
          <q-menu data-test-id="header-burger-menu">
            <q-list style="min-width: 180px">
              <q-item clickable v-close-popup :to="{ name: 'content-catalog' }">
                <q-item-section>{{ t('header.packs') }}</q-item-section>
              </q-item>
              <q-item clickable v-close-popup :to="{ name: 'content-maps' }">
                <q-item-section>{{ t('header.maps') }}</q-item-section>
              </q-item>
              <q-item clickable v-close-popup :to="{ name: 'support' }">
                <q-item-section>{{ t('header.support') }}</q-item-section>
              </q-item>
              <q-item
                v-if="auth.isStaff"
                clickable
                v-close-popup
                :to="{ name: 'content-staff' }"
                data-test-id="header-burger-moderation"
              >
                <q-item-section>{{ t('header.moderation') }}</q-item-section>
              </q-item>
              <q-item
                v-if="showAccountNav"
                clickable
                v-close-popup
                :to="{ name: 'account' }"
                data-test-id="header-burger-account"
              >
                <q-item-section>{{ t('auth.accountNavAria') }}</q-item-section>
              </q-item>
              <q-item
                clickable
                v-close-popup
                data-test-id="header-burger-theme"
                @click="onToggleTheme"
              >
                <q-item-section>{{ t('header.theme') }}</q-item-section>
              </q-item>
              <q-item
                v-if="showSessionLogout"
                clickable
                v-close-popup
                data-test-id="header-burger-logout"
                @click="onSessionLogout"
              >
                <q-item-section>{{ t('auth.logout') }}</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </q-btn>
      </q-toolbar>
    </q-header>

    <q-dialog v-model="leaveConfirmOpen">
      <q-card style="min-width: 280px">
        <q-card-section>
          <div class="text-body1">{{ t('game.leaveConfirm') }}</div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat :label="t('game.leaveCancel')" v-close-popup />
          <q-btn color="primary" :label="t('game.leaveExit')" @click="onConfirmLeave" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Shared standings table from header list (D5 / SC-PRESENCE-72/74). -->
    <q-dialog v-model="standingsOpen">
      <q-card style="min-width: 280px" data-test-id="standings-modal">
        <q-card-section>
          <GameKnowledgeStandingsTable />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn color="primary" :label="t('game.knowledgeDeliveredModalOk')" v-close-popup />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="emailVerifyReminderOpen" persistent>
      <q-card style="min-width: 280px">
        <q-card-section>
          <div class="text-h6 q-mb-sm">{{ t('auth.verifyReminderTitle') }}</div>
          <div class="text-body1">{{ t('auth.verifyReminderText') }}</div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn
            flat
            :label="t('auth.verifyReminderDismiss')"
            @click="dismissEmailVerifyReminder"
          />
          <q-btn
            color="primary"
            :label="t('auth.verifyReminderGoCabinet')"
            @click="goToCabinetFromReminder"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- SC-BRAND-17: crumbs inside page-container (header offset zone), before router-view -->
    <!-- SC-BRAND-23 / D7: --with-crumbs flex column so Quasar page min-height does not stack under crumbs -->
    <q-page-container :class="{ 'q-page-container--with-crumbs': breadcrumbItems.length > 0 }">
      <div
        v-if="breadcrumbItems.length"
        class="app-breadcrumbs q-px-md"
        data-test-id="app-breadcrumbs"
      >
        <q-breadcrumbs>
          <q-breadcrumbs-el
            v-for="(crumb, idx) in breadcrumbItems"
            :key="`${crumb.label}-${idx}`"
            :label="crumb.label"
            :to="crumb.to"
            :data-test-id="crumb.testId"
            @click="onBreadcrumbClick(crumb, $event)"
          />
        </q-breadcrumbs>
      </div>
      <q-banner v-if="theme.error" dense rounded class="bg-negative text-white q-ma-md">
        {{ theme.error }}
        <template #action>
          <q-btn flat dense label="OK" @click="theme.error = null" />
        </template>
      </q-banner>
      <router-view />
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuasar } from 'quasar';
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router';

import logoDark from '@/assets/brand/logo-dark.png';
import logoLight from '@/assets/brand/logo-light.png';
import GameKnowledgeStandingsTable from '@/components/GameKnowledgeStandingsTable.vue';
import { useAuthStore } from '@/stores/auth';
import { useContentStore } from '@/stores/content';
import { useGameStore } from '@/stores/game';
import { useMapsStore } from '@/stores/maps';
import { useThemeStore } from '@/stores/theme';

const EMAIL_VERIFY_REMINDER_KEY = 'ht-email-verify-reminder';

const AUTH_ROUTE_NAMES = new Set(['login', 'forgot-password', 'confirm-email', 'reset-password']);

const PACKS_BREADCRUMB_ROUTES = new Set([
  'content-catalog',
  'content-pack',
  'content-pack-new',
  'content-pack-edit',
  'content-pack-tasks',
  'content-pack-add-task-set',
  'content-pack-moderation',
]);

const MAPS_BREADCRUMB_ROUTES = new Set(['content-maps', 'content-map-edit']);

const MODERATION_BREADCRUMB_ROUTES = new Set([
  'content-staff',
  'content-staff-request',
  'content-staff-request-tasks',
  'content-my-moderation',
]);

const { t } = useI18n();
const $q = useQuasar();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const game = useGameStore();
const content = useContentStore();
const maps = useMapsStore();
const theme = useThemeStore();

/** Theme-aware wordmark (D2): dark UI → light letters; light UI → dark letters. */
const brandLogoUrl = computed(() => ($q.dark.isActive ? logoDark : logoLight));

const leaveConfirmOpen = ref(false);
const standingsOpen = ref(false);
const emailVerifyReminderOpen = ref(false);
/** Fallback when sessionStorage is unavailable (private mode). */
let emailVerifyReminderShown = false;

const isGameRoute = computed(() => route.name === 'game');
const isLoginRoute = computed(() => AUTH_ROUTE_NAMES.has(String(route.name)));

/**
 * Header list + standings dialog: multi rooms in phase `playing` only
 * (SC-PRESENCE-72/73 — not waiting/countdown; finish/cut seats stay in playing).
 */
const showStandingsControl = computed(
  () => isGameRoute.value && game.phase === 'playing' && Number(game.maxSeats) >= 2,
);

/** Narrow viewport → burger for sections (SC-BRAND-14). */
const isNarrow = computed(() => $q.screen.lt.md);

/** Authenticated non-Game / non-auth screens show section nav (SC-BRAND-11, SC-LEAVE-12). */
const showSectionNav = computed(
  () => auth.isAuthenticated && !isGameRoute.value && !isLoginRoute.value,
);

/** SC-BRAND-19 / D21: fold Acc/Theme/Logout into section burger on narrow only. */
const foldChromeIntoBurger = computed(() => showSectionNav.value && isNarrow.value);

/** Brand logo click mode (design D2) — always same button DOM (SC-BRAND-09). */
const brandLogoMode = computed<'noop' | 'leave' | 'toLobby'>(() => {
  const name = route.name;
  if (name === 'game') {
    return 'leave';
  }
  if (name === 'lobby') {
    return 'noop';
  }
  // Auth + other authenticated → lobby (SC-BRAND-04; guest may bounce via requiresAuth)
  return 'toLobby';
});

const brandLogoAria = computed(() => {
  if (brandLogoMode.value === 'leave') {
    return t('game.leave');
  }
  return t('auth.backToLobby');
});

/** Registered non-anonymous — cabinet link in header (design D7). */
const showAccountNav = computed(
  () => auth.isAuthenticated && auth.user && !auth.user.anonymous && !isLoginRoute.value,
);

/** Session logout for registered only (SC-BRAND-13); never on Game (SC-LEAVE-11). */
const showSessionLogout = computed(
  () =>
    auth.isAuthenticated &&
    !!auth.user &&
    !auth.user.anonymous &&
    !isGameRoute.value &&
    !isLoginRoute.value,
);

type Crumb = {
  label: string;
  to?: RouteLocationRaw;
  testId?: string;
};

/** Lobby root crumb — always navigable (SC-BRAND-20 / D17). */
const lobbyCrumb = (): Crumb => ({
  label: t('header.lobby'),
  to: { name: 'lobby' },
  testId: 'breadcrumb-lobby',
});

/** D17: explicit push so Lobby (and other linked crumbs) are never dead labels. */
function onBreadcrumbClick(crumb: Crumb, e: Event) {
  if (!crumb.to) {
    return;
  }
  // Let modified / middle-clicks keep native `<a :to>` behavior (new tab, etc.).
  const me = e as MouseEvent;
  if (me.metaKey || me.ctrlKey || me.shiftKey || me.altKey || me.button === 1) {
    return;
  }
  e.preventDefault();
  void router.push(crumb.to);
}

const breadcrumbItems = computed((): Crumb[] => {
  const name = String(route.name ?? '');
  if (!auth.isAuthenticated || isGameRoute.value || isLoginRoute.value) {
    return [];
  }
  if (PACKS_BREADCRUMB_ROUTES.has(name)) {
    const crumbs: Crumb[] = [
      lobbyCrumb(),
      { label: t('header.packs'), to: { name: 'content-catalog' } },
    ];
    if (name === 'content-catalog' || name === 'content-pack-new') {
      if (name === 'content-pack-new') {
        crumbs.push({ label: t('content.create') });
      }
      return crumbs;
    }
    const packTitle = content.pack?.title || content.draft?.title || t('content.untitled');
    const packId = String((route.params as { id?: string }).id ?? '');
    if (name === 'content-pack') {
      crumbs.push({ label: packTitle });
    } else {
      crumbs.push({
        label: packTitle,
        to: { name: 'content-pack', params: { id: packId } },
      });
    }
    if (name === 'content-pack-edit') {
      crumbs.push({ label: t('content.edit') });
    } else if (name === 'content-pack-tasks') {
      crumbs.push({ label: t('content.taskSets') });
    } else if (name === 'content-pack-add-task-set') {
      crumbs.push({ label: t('content.addTaskSet') });
    } else if (name === 'content-pack-moderation') {
      crumbs.push({ label: t('content.moderationTitle') });
    }
    return crumbs;
  }
  if (MAPS_BREADCRUMB_ROUTES.has(name)) {
    const crumbs: Crumb[] = [
      lobbyCrumb(),
      { label: t('header.maps'), to: { name: 'content-maps' } },
    ];
    if (name === 'content-map-edit') {
      // Maps have no title field — use author (+ seats) for the entity crumb (SC-MAP-44).
      const mapId = String((route.params as { id?: string }).id ?? '');
      const m =
        maps.map?.id === mapId
          ? maps.map
          : (maps.list?.find((row) => row.id === mapId) ?? maps.map);
      const author = m?.authorDisplayName;
      const seatLabel = m
        ? t('maps.seatConfig', {
            players: m.players,
            tourists: m.touristsPerPlayer,
          })
        : '';
      crumbs.push({
        label: author ? (seatLabel ? `${author} · ${seatLabel}` : author) : t('maps.untitled'),
      });
    }
    return crumbs;
  }
  // SC-BRAND-18 / D20: staff + author moderation crumbs (Lobby / Модерация [/ …])
  if (MODERATION_BREADCRUMB_ROUTES.has(name)) {
    const crumbs: Crumb[] = [lobbyCrumb()];
    if (name === 'content-my-moderation') {
      crumbs.push({ label: t('header.moderation') });
      return crumbs;
    }
    crumbs.push({ label: t('header.moderation'), to: { name: 'content-staff' } });
    if (name === 'content-staff') {
      return crumbs;
    }
    const preview = content.staffPreview;
    const entityLabel =
      preview?.pack?.title || preview?.map?.authorDisplayName || t('content.untitled');
    const requestId = String((route.params as { id?: string }).id ?? '');
    if (name === 'content-staff-request') {
      crumbs.push({ label: entityLabel });
    } else {
      crumbs.push({
        label: entityLabel,
        to: { name: 'content-staff-request', params: { id: requestId } },
      });
      if (name === 'content-staff-request-tasks') {
        crumbs.push({ label: t('content.taskSets') });
      }
    }
    return crumbs;
  }
  return [];
});

/**
 * Active peek-outcome flash (SC-PRESENCE-36 / D4).
 * Store timer clears `peekStatusFlash` after PEEK_STATUS_FLASH_MS; until is a guard only.
 * Top-center Notify toast is fired from the game store on peekClose (SC-BOARD-88 / D9).
 */
const activePeekStatusFlash = computed(() => {
  const flash = game.peekStatusFlash;
  return flash && flash.until > Date.now() ? flash : null;
});

/** Quasar semantic color while flash replaces ordinary match-status. */
const statusFlashClass = computed(() => {
  const flash = activePeekStatusFlash.value;
  if (!flash) {
    return undefined;
  }
  if (flash.kind === 'correct') {
    return 'text-positive';
  }
  if (flash.kind === 'wrong') {
    return 'text-negative';
  }
  return 'text-warning';
});

/** Same branches as former GamePage statusLabel (SC-PRESENCE-23); flash first (D4). */
const statusLabel = computed(() => {
  const flash = activePeekStatusFlash.value;
  if (flash) {
    return t(`game.peekStatusFlash.${flash.kind}`);
  }
  if (game.phase === 'countdown') {
    return 'Старт…';
  }
  switch (game.status) {
    case 'connecting':
      return 'Подключение…';
    case 'waiting':
    case 'playing': {
      if (game.phase === 'playing' && game.currentTurnSessionId) {
        if (game.isMyTurn) {
          return 'Ваш ход';
        }
        if (game.mySeat) {
          return 'Ход соперника';
        }
        return 'Ход игрока';
      }
      return game.phase === 'playing' ? 'Игра идёт' : 'Ожидание соперника';
    }
    case 'finished':
      return 'Игра окончена';
    default:
      return 'Нет комнаты';
  }
});

/** Confirm only when seated ∧ playing ∧ !finishPlace ∧ !timeExpired (SC-LEAVE-05/07). */
const needsLeaveConfirm = computed(
  () => game.isSeated && game.isPlaying && !game.isMySeatFinished && !game.isMySeatTimeExpired,
);

// Restore on ready / identity change — not on in-memory `user.theme` patches after POST.
// Source must be a stable multi-source array (not a getter that allocates a new [] each run),
// otherwise any invalidate (e.g. replacing auth.user) re-fires even when primitives are unchanged.
watch(
  [() => auth.ready, () => auth.user?.id, () => auth.user?.anonymous],
  () => {
    if (auth.ready) {
      void theme.syncFromAuthUser(auth.user);
    }
  },
  { immediate: true },
);

/** Once-per-session reminder → cabinet (SC-EMAIL-08/09); not that mail was already sent. */
watch(
  [() => auth.ready, () => auth.needsEmailVerification, () => route.name],
  () => {
    if (!auth.ready || !auth.needsEmailVerification) {
      return;
    }
    if (
      route.name === 'login' ||
      route.name === 'forgot-password' ||
      route.name === 'confirm-email' ||
      route.name === 'reset-password'
    ) {
      return;
    }
    if (emailVerifyReminderShown) {
      return;
    }
    try {
      if (sessionStorage.getItem(EMAIL_VERIFY_REMINDER_KEY) === '1') {
        emailVerifyReminderShown = true;
        return;
      }
    } catch {
      // private mode — use in-memory flag below
    }
    // Mark seen when shown so a new tab in the same browser session does not
    // re-open the reminder (SC-EMAIL-08 once-per-session).
    emailVerifyReminderShown = true;
    markEmailVerifyReminderSeen();
    emailVerifyReminderOpen.value = true;
  },
  { immediate: true },
);

watch(isGameRoute, (onGame) => {
  if (!onGame) {
    leaveConfirmOpen.value = false;
    standingsOpen.value = false;
    // Belt-and-suspenders with leaveGame finally — allow remount rejoin.
    game.consentedLeaving = false;
  }
});

watch(showStandingsControl, (show) => {
  if (!show) {
    standingsOpen.value = false;
  }
});

function markEmailVerifyReminderSeen() {
  try {
    sessionStorage.setItem(EMAIL_VERIFY_REMINDER_KEY, '1');
  } catch {
    // ignore
  }
}

function dismissEmailVerifyReminder() {
  markEmailVerifyReminderSeen();
  emailVerifyReminderOpen.value = false;
}

function goToCabinetFromReminder() {
  markEmailVerifyReminderSeen();
  emailVerifyReminderOpen.value = false;
  void router.push({ name: 'account' });
}

function onToggleTheme() {
  void theme.toggle();
}

function onBrandLogoClick() {
  if (brandLogoMode.value === 'leave') {
    onExitClick();
    return;
  }
  if (brandLogoMode.value === 'toLobby') {
    void router.push({ name: 'lobby' });
  }
}

function onExitClick() {
  if (needsLeaveConfirm.value) {
    leaveConfirmOpen.value = true;
    return;
  }
  void onLeave();
}

function onConfirmLeave() {
  leaveConfirmOpen.value = false;
  void onLeave();
}

async function onLeave() {
  await game.leaveGame();
  await router.push({ name: 'lobby' });
}

async function onSessionLogout() {
  await game.leaveGame();
  await auth.logout();
  await router.replace({ name: 'login' });
}
</script>

<style scoped>
/* D3: 28px mark + inset → toolbar content band 40px */
.app-header-toolbar {
  min-height: 40px;
}

.brand-logo {
  height: 28px;
  width: auto;
  object-fit: contain;
  display: block;
}

.brand-logo-control {
  display: inline-flex;
  align-items: center;
  padding: 2px 4px;
  margin: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  border-radius: 4px;
  line-height: 0;
}

.brand-logo-control:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}

/* Page-container offset zone — not inside elevated q-header (SC-BRAND-17).
 * Size/color tokens live in app.scss (Visual Spec crumb). */
.app-breadcrumbs {
  background: var(--q-page-bg, transparent);
}
</style>
