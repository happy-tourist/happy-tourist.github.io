Before work: local [`project-map.md`](project-map.md) (key `happy-tourist-meta` → `..`), then [`happy-tourist-meta/docs/projects-map.md`](../happy-tourist-meta/docs/projects-map.md) (+ optional `projects-map.local.yaml` in meta). Canonical doc links — `happy-tourist-meta/docs/...`.

Skills and OpenSpec live in **happy-tourist-meta**. Before choosing a skill: [`happy-tourist-meta/.agents/skills/client/`](../happy-tourist-meta/.agents/skills/client/) (see [`happy-tourist-meta/.agents/AGENTS.md`](../happy-tourist-meta/.agents/AGENTS.md)).

## What This Application Is

`happy-tourist-client` (`happy-tourist-client-2` in `package.json`) is the browser SPA for online board game «Счастливый турист». Players authenticate, join a lobby, create or enter a Colyseus room, and play a realtime game against another player.

This repository (`happy-tourist.github.io`) is the client-only frontend. The sibling Colyseus server lives in [`../happy-tourist-server`](../happy-tourist-server) and is reached via WebSocket / HTTP URLs from env (`VITE_COLYSEUS_URL`, `VITE_API_URL`).

## What It Is Used For

Main scenarios:

- Register / sign in with email and password (Colyseus Auth); soft email verify via cabinet (no auto mail on register); confirm/reset via SPA pages + JSON.
- Sign in anonymously as a guest; Google one-click.
- Request password reset from forgot-password page (explicit not-found when email unknown).
- Confirm email / set new password on public hash routes (`/#/confirm-email`, `/#/reset-password`).
- Browse available tourist rooms in the lobby (live `LobbyRoom` subscribe; leave lobby before enter `tourist`); open Support, content packs («Наборы» → unified catalog), or content maps («Карты») from the lobby header.
- Create support tickets (topic + body; `change_pack` + catalog pack select), view own list / thread; staff (moderator|admin) queue; admin users page to change roles.
- Browse content packs: unified catalog (`/content/packs`; collection route redirects); create; filters/favorites; single creator working copy until first catalog approve; unified Submit gated by server `hasUnsubmittedChanges` (reload-safe); untouched new pack shell hidden until first semantic save; top hard-delete when server `canHardDelete` (never-published draft|pending|needs_revision); own pending stays editable (first save → draft); catalog cards ~180×260 `PackListCardTile` with published-only set preview from `taskSetsPreview` (SC-PACK-228/249…254); live/editor task-set lists use `PackTaskSetCardTile` (SC-PACK-229/239…248); answer lists use portrait pack-card `PackAnswerCardTile` (~156×206, column content/desc, content **24px**, outline+icon Edit = `content.edit` — SC-PACK-222/225/282/283); task lists use portrait `PackTaskTile` (dots + word badge + question **24px** + filled peek minis via `lib/taskFilledSlots`; Edit = `content.edit` — SC-PACK-278/283) in `.pack-card-grid`; answer/task create/edit in dialogs (add control above list; task dialog = dots+badge + `.peek-slot-like--portrait` + `.peek-answer-mini` pool via `PackTaskComposeDialog` SC-PACK-256…263/276…281, reusable pool SC-PACK-263 / peek SC-BOARD-49/50…54; no AddTaskSet top live-card grid); quiet AddTaskSet draft autosave + discard; editor answers/tasks CSV (`;` dialect, framed panel / `PackTasksCsvControls` outside dialog; no import dialog); live staff Edit (exclusive lock) / soft-unpublish/republish (pack confirm warns open requests cancelled — SC-PACK-139) / non-staff add-task-set (in-catalog; **no** collection gate); staff queue clean pending|needs_revision only (Approve / «Доработать» + Take); staff-save must not leave a false draft badge for staff (SC-PACK-230, server); cascade yellow (`cascade-gap-outline` on Editor + Tasks); support topic `change_pack` + in-catalog pack select; no block UI.
- Browse content maps («Карты» `/content/maps`): approved in-catalog for any JWT; author’s own never-published drafts; paint editor board-comparable field + under-map palette kind skins (SC-MAP-54/71/72) with anti-stale quiet save (SC-MAP-53); submit / my-moderation / shared staff queue type badge pack|map; soft-unpublish + staff Edit lock; no collection; **wired into tourist-room create** (map picker + snapshot).
- Create a game with chosen **map** + **pack/task sets** + maxSeats + opponentMode people|ai (capacity = map.players, including 1; **no** grille/catapult density — server 15%/20%), or join by room id.
- Open Game and view the tourist board with synced seats (pieces appear only in `playing`) and a four-slot tourist strip inside the seated sticky bottom HUD once own pieces exist (wide row; HUD ≤~420 → 2×2; **no** chip/`q-menu`); on own turn submit one-step `move` / free `rescue` / `returnFromFinish` via the game store (one board action per turn; **no** push/end-turn/peek-open); landing on center finishes a piece; full finish or penultimate cut opens delivered-knowledge modal (`finishPlace` 0→1, distinct finish|cut copy via `knowledge.outcome`; multi embeds standings + provisional/final place); presence: opponents (or spectator all) above board; seated HUD = own + strip; say@12 + focus@3; 60s turn ring; **public** delivered on all avatars + lightbulb; board TL + own strip TR yellow carried; red TR `remainingTurns` above grille; header list standings when `maxSeats ≥ 2` in `playing`; Notify toasts for peek outcomes + `allJailSkip`; open-on-land shared Q&A; seated+online may `sendSay`; underfilled waiting may `sendReady`.
- Leave the room via shared App header brand logo on Game (accessible name «Выход из игры» / `game.leave`; match status centered in the same header; no Material `logout` leave; no room id chrome); auth and other authenticated pages use the same always-button logo to go toward lobby (`auth.backToLobby` aria; no page «В лобби»; lobby click is noop); seated players in phase `playing` without finish place or time-expired confirm before consented leave; sign out.

## Who The Users Are

Main users:

- Casual players who want a short online board game «Счастливый турист» match in the browser.
- Guests (anonymous Colyseus auth), registered users (email/password), and Google one-click (`loginWithGoogle` / `signInWithProvider('google')`).
- Moderators / admins (product `role` from userdata) for support staff queue, content-pack and content-map moderation, and (admin only) user role assignment.

There is no separate CMS. Support, content packs/maps, and role admin are in-app pages (`/support`, `/content/*`, `/admin/users`) over JWT HTTP — not a full admin console. Registered users have a personal cabinet (`/account`) for display name, change-password (email/password only), and soft email confirm / change-email; confirm and password-reset UX is **client SPA** + JSON (not API HTML). Register / reset / change-password share a product password policy (≥8 + lower/upper/digit/symbol) with an advisory strength meter. Auth-email human-facing copy is **Russian** and mentions checking the spam folder.

## Important

This is a realtime multiplayer client, not a static brochure site. Auth token is managed by `@colyseus/sdk` (`client.auth`, token key `colyseus-auth-token`). Protected routes wait for `auth.whenReady()` before silent guest / Lobby fallback (Login is direct-URL only). Seating/turn/knowledge/trap rules live on the server; Game mirrors synced seats + `phase` / `maxSeats` / `currentTurnSessionId` / `turnUntil` / `turnBudgetSeconds` / `removedTaskKeys` / grille/catapult keys / piece `trapped`/`remainingTurns`/`knowledge` / seat `finishPlace` (0|1) / `deliveredKnowledge`/`deliveredAt` / `isBot`, listens private `knowledge` for `outcome` ± optional write-through (schema authoritative for scores; `allJailWarning` inert; `allJailSkip` → Notify), shows local select/hints only while `isPlaying` and on own turn (not finished; trapped locked; board-action spent gate — clear on turn leave **or** same-seat `turnUntil` re-arm SC-MOVE-128), and submits via `game.sendMove` / `sendRescue` / `sendReturnFromFinish` / `sendPeekPlace` / `sendPeekSubmit`. Ready uses `sendReady`. Preset say is ephemeral — not schema. Create options `{ mapId, packId, taskSetIds, maxSeats, opponentMode }` — **no** density; mirror seat `isBot` for presence «AI» caption.

Deploy target: GitHub Pages (user/org site at domain root). Router mode is **hash** so deep links work without a history fallback (CI also copies `index.html` → `404.html`).

## Core Stack

- `vue` 3 - UI framework (Composition API / `<script setup>`).
- `vue-router` 5 - routing (hash mode).
- `pinia` 4 - application state.
- `quasar` 2 + `@quasar/app-vite` 3 - UI kit and Vite-based Quasar CLI.
- `vue-i18n` 11 - i18n (boot file; default locale `en-US`).
- `@colyseus/sdk` 0.18 - realtime client, auth, HTTP helper.
- `@colyseus/auth` - listed dependency; **server-side** package. Client auth goes through `client.auth` from the SDK.
- `typescript` - primary language (strict mode in Quasar build).

## UI And Components

- Quasar components (`q-page`, `q-card`, `q-btn`, `q-list`, …) with Material Icons + Roboto extras.
- Quasar `Dark` plugin for chrome light/dark; Sass variables in `src/css/quasar.variables.scss`; global styles in `src/css/app.scss` (`.text-muted`; `.app-page-bg` theme×viewport fixed shell art SC-BRAND-21; `.pack-card-grid` wrap + translucent underlay SC-PACK-285 for pack/map/lobby card hosts).
- Shared elevated `q-header` in `App.vue` (always-button theme wordmarks `logo-light.png` / `logo-dark.png` via `$q.dark.isActive`, height 28px / toolbar min-height 40 SC-BRAND-29/30 left — no separate DOM text label SC-BRAND-25; Packs/Maps/Support + staff Модерация; wide Acc/Theme/icon-only Logout (guest: theme only, no login) SC-BRAND-22/31; narrow section burger rightmost with Acc/Theme/Logout **or** guest Theme-only in menu — SC-BRAND-19/24; on Game centered match status + leave = logo click and icon-only `header-game-leave` aria `game.leave` SC-LEAVE-13). Packs/maps/moderation breadcrumbs sit **inside** `q-page-container` (not in the elevated header — SC-BRAND-17…18); Lobby crumb navigates to lobby (SC-BRAND-20). Guest preference → `localStorage` (`ht-theme`); registered → `GET /api/theme` restore (not JWT-only) + `POST /api/theme` on toggle. Tourist board scoped CSS is independent of chrome Dark; removed cells stay transparent holes over shell art (SC-THEME-07).
- Route pages under `src/pages/` (`LoginPage`, `ForgotPasswordPage`, `ConfirmEmailPage`, `ResetPasswordPage`, `AccountPage`, `LobbyPage`, `SupportPage`, `SupportTicketPage`, `SupportStaffPage`, `AdminUsersPage`, `GamePage`).
- Document title `productName` = `Happy Tourist`; `index.html` links only `favicon.ico` (`public/favicon.ico`). Brand assets: `src/assets/brand/logo-light.png` + `logo-dark.png` (theme wordmarks; no `logo.png`); shell page JPGs `src/assets/packs/pack-bg-{desktop|mobile}-{light|dark}.jpg` (SC-BRAND-21).
- Scaffold leftovers may remain (`EssentialLink.vue`, `example-store.ts`) — prefer the login/forgot/confirm/reset/account/lobby/support/game flow above (dead `pages/index*` / Quasar logo SVG / PNG favicon set removed).

## Data And Utilities

- Colyseus `Client` singleton from `src/boot/colyseus.ts` (`VITE_COLYSEUS_URL`).
- Env (Vite): `VITE_COLYSEUS_URL`, `VITE_API_URL` — typed in `env.d.ts`; local files `.env.development` / `.env.production`; CI injects GitHub Actions `vars`.
- Path alias `@/*` → `src/*` (Quasar / Vite).

## Specific Tasks

- Colyseus Auth — register (name + password policy), email/password login, anonymous, Google, forgot-password, SPA confirm/reset JSON, cabinet displayName / change-password / send-confirm / change-email, logout via `stores/auth`.
- Tourist room name constant `TOURIST_ROOM = 'tourist'` in `stores/game`.
- Live lobby listing via `subscribeLobby` / `unsubscribeLobby` (`joinOrCreate('lobby', { filter: { name: 'tourist' } })`); clear stale `rooms` until fresh snapshot; join busy-lock on LobbyPage; HTTP `GET /rooms/tourist` remains unused fallback.
- Room lifecycle: `create({ maxSeats, opponentMode })` / `joinById`, `onStateChange`, `leave`, `sendMove` → `move`, `sendRescue` → `rescue`, `sendReturnFromFinish` → `returnFromFinish`, `sendReady` → `ready`, `sendSay` → `say` + `onMessage('say'|'knowledge'|'peekClose'|'allJailSkip')` (`allJailWarning` inert; push/peek-open/endTurn retired).
- GitHub Pages deploy — `.github/workflows/deploy.yml` (`quasar build -m spa`).

## Development Tools

- `eslint` flat config (`eslint.config.js`) + `prettier` (`.prettierrc.json`).
- `vue-tsc` / `vite-plugin-checker` - typecheck during build/dev tooling.
- Scripts: `dev` (`quasar dev`), `build` (`quasar build`), `lint` / `lint:check`, `typecheck`, `test` (`vitest run`), `test:watch` (`vitest`).
- Unit tests: Vitest + `@vue/test-utils` + `jsdom` (`vitest.config.ts`, `test/setup.ts` — Pinia/`$t`/`useI18n` + mocked `@/boot/colyseus`). Conventions: meta skill [`work-with-test`](../happy-tourist-meta/.agents/skills/client/work-with-test/SKILL.md). OpenSpec client tasks include vitest + `npm test` (not lint/typecheck alone). Not mocha/Jest (server uses mocha).
- Package manager: npm lockfile is present (`package-lock.json`); README also mentions pnpm.

Application boot is Quasar CLI-driven (`quasar.config.ts` → boot files), not a hand-written `main.ts` entry for app plugins.

## How Boot / App Startup Is Organized

`quasar.config.ts` registers boot files: `theme`, `i18n`, `colyseus`, `driver`, and `framework.plugins: ['Dark', 'Notify']`. Pinia is enabled via Quasar store entry `src/stores/index.ts`. Router is `src/router/index.ts` with manual routes (`filenameBasedRouting: false`).

Typical order conceptually:

1. Quasar creates the Vue app and installs Pinia.
2. Boot `theme` — apply Quasar Dark from `localStorage` (`ht-theme`) or `auto`.
3. Boot `i18n` — `createI18n` + `app.use(i18n)`.
4. Boot `colyseus` — exports `client`, sets `app.config.globalProperties.$colyseus`.
5. Boot `driver` — `@gfmois/vue3-driver` + `driver.js` CSS; `defaultScope: 'lobby'`; RU chrome `nextBtnText`/`prevBtnText`/`doneBtnText` (Далее/Назад/Готово, i18n + static fallback); tour `onDestroyed` routes by `activeDriverScope` → lobby `onTourDestroyed` / game `onTourDestroyed` (SC-ONBOARD-04/11; design D2); dark `.driver-popover` under `body.body--dark` in `app.scss` (SC-ONBOARD-12).
6. Router `beforeEach` (`authGuard.ts`) awaits `useAuthStore().whenReady()`; ordinary `requiresAuth` without session → silent `loginAnonymously` (stay on target; fail / no-session → `/lobby` once, or stay if already Lobby — never Login); staff/admin without session → `/lobby` (no anonymous on that hop); Login `guest` bounce only for registered; other `meta.guest` bounce any authenticated. Login is reached only by direct URL (no header login affordance).
7. Root `App.vue` mounts `q-layout.app-page-bg` → shared `q-header` (always-button theme wordmarks 28px / toolbar 40 SC-BRAND-29/30 left; theme toggle; on Game also status + leave via logo + icon-only `header-game-leave`; auth/other → lobby, lobby noop) → `router-view`; stable `watch` on `auth.ready` / user id / anonymous restores theme via `GET /api/theme` (registered) or `localStorage` (guest) — do not replace `auth.user` after GET (avoids restore request storm).

## What Is Connected Globally

Through Quasar / Vue app:

- Pinia stores (`auth`, `theme`, `game`, `support`, `content`, `maps`, `lobbyOnboarding`, `gameOnboarding`, scaffold `counter`).
- Vue Router.
- vue-i18n.
- Quasar framework (auto-import).
- vue3-driver plugin (lobby + game onboarding tours).

Through `app.config.globalProperties`:

- `$colyseus` - shared `Client` instance (prefer importing `client` from `@/boot/colyseus` in script).

Runtime env (build-time Vite):

- `import.meta.env.VITE_COLYSEUS_URL`
- `import.meta.env.VITE_API_URL`

## What Is In `App.vue`

Shared shell:

- `q-layout.app-page-bg` (SC-BRAND-21) → `q-header` (always-button theme wordmarks 28px / toolbar 40 SC-BRAND-29/30 left; theme toggle; icon-only registered logout / guest theme only — no login SC-BRAND-22/24/31; Login via direct URL only; on Game centered match status + icon-only leave) → `q-page-container` (`--with-crumbs` flex when breadcrumbs — SC-BRAND-23) → theme `q-banner` + `<router-view />`.
- On Game: leave confirm `q-dialog` + `leaveGame` → lobby (`stores/game`); auth logo → lobby (guest may bounce via guard); lobby logo noop; other authenticated logo → lobby (no page «В лобби»).
- Top opponents / spectator presence + seated sticky `.game-hud` (own + strip; translucent rgba α 0.78 — SC-PRESENCE-34) stay on `GamePage` (not in App).

## Combined Structure (`src`)

- `assets` - static assets (`brand/logo-light.png` + `logo-dark.png` theme wordmarks, `packs/pack-bg-*.jpg` shell art, tourists, grilles, catapults).
- `boot` - Quasar boot files (`theme`, `i18n`, `colyseus`, `driver`).
- `components` - reusable widgets (mostly scaffold).
- `css` - `app.scss` (`.app-page-bg`, `.pack-card-grid` + underlay), Quasar variables.
- `i18n` - locale messages (`en-US`).
- `pages` - route-level views (login / lobby / support / content / admin / game).
- `router` - `authGuard.ts` (`authBeforeEach`) + `index.ts` (wires guard) + `routes.ts`.
- `stores` - Pinia: `auth`, `theme`, `game`, `support`, `content`, `maps`, `lobbyOnboarding`, `gameOnboarding`, `example-store` (scaffold).

Outside `src`:

- `public` - product `favicon.ico` only (no scaffold PNG icon set).
- `package.json` - `productName` = `Happy Tourist`.
- `quasar.config.ts` - Quasar/Vite app config.
- `.github/workflows` - GitHub Pages deploy.
- `.env.development` / `.env.production` - local env defaults.

## Pages And Dependency Direction

Route pages live in `src/pages/*Page.vue`. Prefer: `pages` → `stores` / `boot` / `components`. Keep Colyseus I/O inside Pinia stores (`auth`, `game`, `support`, `content`) rather than scattering `client.*` calls across many components.

## Business Entities And Areas

- **Auth** - `stores/auth` + `pages/LoginPage` + `ForgotPasswordPage` + `AccountPage` + App verify reminder (once per `sessionStorage`, mark seen when shown). SDK: `registerWithEmailAndPassword`, `signInWithEmailAndPassword`, `signInAnonymously`, `signInWithProvider('google')`, `sendPasswordResetEmail`, `signOut`, `onChange`; HTTP send-confirm / change-email. Post-send UI RU + spam hint.
- **Lobby / rooms** - `stores/game.subscribeLobby` / `unsubscribeLobby` + `pages/LobbyPage`. Live Colyseus `LobbyRoom` (filter `tourist`); quiet resubscribe on drop; after tourist attach initiate `void unsubscribeLobby()` (SC-LOBBY-05/37); create modal maxSeats + opponentMode people|ai (`person`/`smart_toy` — SC-LOBBY-50…52; **no** grille/catapult density — SC-LOBBY-40/41). First-visit onboarding: persistent welcome + Driver tour (`stores/lobbyOnboarding` + `stores/gameOnboarding`, device `doneHints` / `doneBundles`, Complete vs Repeat, people create/join gate SC-LOBBY-60…63, create chain map→pack→seats/opponent/taskSets, `boot/driver` + `activeDriverScope`, RU chrome + dark popover — SC-ONBOARD-01…25; no server sync).
- **Game session** - `stores/game` room attach (mirror seats/pieces + `remainingTurns`/`knowledge`/`isBot` / seat `deliveredKnowledge`/`deliveredAt` / `phase` / `maxSeats` / `turnUntil` / traps; HUD mirrors `knowledgeDelivered`/`knowledgePieces` + private `knowledgeOutcome`/`knowledgeSynced`; getter `knowledgeStandings`; Notify peek + `allJailSkip` toasts; `sendMove`/`sendRescue`/`sendReturnFromFinish`/`sendPeekPlace`/`sendPeekSubmit`/`sendReady`/`sendSay`/`sendTrainingPause`; create `{ maxSeats, opponentMode }` no density) + `pages/GamePage` stable `boardPieces` + public knowledge HUD (Material `lightbulb` on all avatars; board TL + strip TR carried) + standings header/modal + bot «AI» caption + turn ring (+ frozen under training pause) + focus@3 + open-on-land peek + finish|cut knowledge modal + presentation travel clip (`lib/travelClip`) + game training Driver bundles / catapult hold (`stores/gameOnboarding`); leave/status/standings in App header on Game.
- **Tourist board** - GamePage CSS Grid from synced `grid` (`lib/boardGeometry` + `lib/tileSkins`); holes for `removedTaskKeys` (landable); grille/catapult overlays (`GRILLE_ANIM_MS=1000`, `CATAPULT_ANIM_MS=1500`, drop-shadow SC-BOARD-58); free rescue + return affordances (**no** push/peek-open/end-turn); open-on-land shared Q&A; presence say@12 + focus@3 + 60s turn ring; public delivered on all avatars + lightbulb; board TL + own strip TR yellow carried; red TR `remainingTurns` above grille; knowledge finish|cut modal on `finishPlace` 0→1 (multi standings); board-busy lock; leave/status/standings in App header.
- **Tourist reconnect** - `localStorage` token + `rejoinGame` (`reconnect` → `joinById`); lobby has no reconnect hold.
- **Support** - `stores/support` + `pages/SupportPage` (create + own list; topic `change_pack` + catalog pack select title/description) + `SupportTicketPage` (thread; packId + live link in body for change_pack) + `SupportStaffPage` (staff queue; moderator|admin; topic + status filters, default all topics / open) + lobby header link «Поддержка» (any JWT, incl. anonymous). HTTP only via `client.http` (no Colyseus room). Guest create: warn no email notify + session-loss risk; anonymous display «Гость»; create/reply: `lazy-rules` + clear → `await nextTick()` → `resetValidation` (no red empty after success); thread message spacing + gap thread→reply; closed read-only + CTA new ticket. i18n RU for topics/statuses/limits.
- **Content packs** (`content/packs`) - `stores/content` + unified catalog nav («Наборы» → `content-catalog`; `content-collection` redirects). **Single creator working copy** until first catalog approve; no personal drafts / dual submit / draftStale. Catalog list rows carry lightweight `taskSetsPreview` (SC-PACK-252/253); cards ~180×260 + published-only set preview ≤4 + overflow (SC-PACK-228/249…254). **Staff soft-unpublish/republish** (`inCatalog`; keep live; ≠ block; pack unpublish confirm `content.unpublishConfirm` warns open moderation requests will be cancelled — SC-PACK-139; server cascade SC-PACK-137…141). Soft-unpublished packs/maps lists + live task-set cards → **staff-only** (non-staff omit; staff muted «СНЯТО»); published in-catalog → add-task-set CTA for anonymous+unverified too (click → login/verify gate; **no** collection gate). Catalog create = Lobby Quasar primary (SC-BRAND-27); grid underlay stays SC-PACK-285 translucent (SC-BRAND-28). Live: staff Edit (exclusive lock) + unpublish/republish; Creator editor: unified Submit (cards + ≥1 task set); staff editor: direct `staffSavePack` (no Submit). Staff queue: open `pending`|`needs_revision` + Take; Approve / «Доработать»; author Cancel. Cascade yellow / D1′ locks retained on unpublished working copy. HTTP via `client.http`. Catalog: any JWT; create/edit/submit: non-anonymous + `emailVerified`; staff `requiresStaff`. Capability: `openspec/specs/content/packs/`.
- **Roles / admin users** - product `role` (`user` \| `moderator` \| `admin`) from auth userdata; `auth.isStaff` / `auth.isAdmin` gate nav only (server enforces). `pages/AdminUsersPage` — non-anonymous users from API + change role (admin only; moderator has no role UI); badge when `emailVerified === false`.

## Pages (routes)

From `src/router/routes.ts`:

| Path                                  | Name                          | Purpose                                                                                                                |
| ------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `/` → `/lobby`                        | —                             | redirect                                                                                                               |
| `/login`                              | `login`                       | auth; `meta.guest`                                                                                                     |
| `/forgot-password`                    | `forgot-password`             | reset request; `meta.guest`                                                                                            |
| `/confirm-email`                      | `confirm-email`               | SPA JSON confirm (`?token=`); **public** (no `guest`)                                                                  |
| `/reset-password`                     | `reset-password`              | SPA JSON reset form (`?token=`); **public**                                                                            |
| `/lobby`                              | `lobby`                       | room list / create / join; Support link; `meta.requiresAuth`                                                           |
| `/account`                            | `account`                     | cabinet (name / password / confirm / change email); `meta.requiresAuth`                                                |
| `/support`                            | `support`                     | create + own tickets (incl. `change_pack` + catalog pack select); `meta.requiresAuth`                                  |
| `/support/staff`                      | `support-staff`               | staff queue; `meta.requiresAuth` + `requiresStaff`                                                                     |
| `/support/:id`                        | `support-ticket`              | ticket thread; `meta.requiresAuth`                                                                                     |
| `/admin/users`                        | `admin-users`                 | list users + set role; `meta.requiresAuth` + `requiresAdmin`                                                           |
| `/content/packs`                      | `content-catalog`             | unified pack catalog (~180×260 cards + `taskSetsPreview`); `meta.requiresAuth`                                         |
| `/content/collection`                 | `content-collection`          | **redirect** → `content-catalog` (legacy; SC-PACK-164); `meta.requiresAuth`                                            |
| `/content/my-moderation`              | `content-my-moderation`       | author «На модерации» list (pending\|needs_revision → Edit; non-staff); `meta.requiresAuth`                            |
| `/content/packs/new`                  | `content-pack-new`            | create → redirect answers; `meta.requiresAuth` (+ verify gate)                                                         |
| `/content/packs/:id`                  | `content-pack`                | live pack (staff Edit + lock; add-task-set beside «Задания»; collect from `inCollection`); `meta.requiresAuth`         |
| `/content/packs/:id/edit`             | `content-pack-edit`           | working copy (creator) or staff live edit + lock session cards↔tasks; unified submit / staff save; `meta.requiresAuth` |
| `/content/packs/:id/add-task-set`     | `content-pack-add-task-set`   | post-publish add-only new task set (SC-PACK-107/108); `meta.requiresAuth`                                              |
| `/content/packs/:id/tasks/:taskSetId` | `content-pack-tasks`          | nested task-set (unpublished / staff session + staff-save); `meta.requiresAuth`                                        |
| `/content/packs/:id/moderation`       | `content-pack-moderation`     | author moderation thread; `meta.requiresAuth`                                                                          |
| `/content/staff`                      | `content-staff`               | open queue pending\|needs_revision; `requiresStaff`                                                                    |
| `/content/staff/requests/:id`         | `content-staff-request`       | staff hub Approve / needs-revision; no block UI; `requiresStaff`                                                       |
| `/content/staff/requests/:id/tasks`   | `content-staff-request-tasks` | redirect → request hub (legacy bookmark); `requiresStaff`                                                              |
| `/game/:roomId`                       | `game`                        | tourist board; `meta.requiresAuth`                                                                                     |
| `/:catchAll(.*)*`                     | —                             | redirect to `/lobby`                                                                                                   |

Router mode: hash (`/#/lobby`, `/#/support`, `/#/content/packs`, `/#/content/staff`, `/#/admin/users`, `/#/confirm-email`, `/#/reset-password`, `/#/game/...`).

## Pinia Stores

- **`auth`** (`stores/auth.ts`, setup store) — `user` (optional `theme`, `emailVerified`, `role`, `displayName`, `hasPassword`), `token`, `loading`, `error`, `ready`; computed `isAuthenticated`, `displayName`, `canChangePassword`, `needsEmailVerification`, `role`, `isStaff`, `isAdmin`; actions `register` / `login` / `loginAnonymously` / `loginWithGoogle` (`formatAuthError` on catch — SC-AUTH-05/16) / `logout` / `forgotPassword` / `confirmEmail` / `resetPassword` / `updateDisplayName` / `changePassword` / `sendEmailConfirmation` / `changeEmail` / `refreshUserData` / `whenReady`. Syncs from `client.auth.onChange`. Role is for UI gating only — server enforces staff/admin.
- **`theme`** (`stores/theme.ts`, setup store) — Quasar Dark preference; guest `localStorage`; registered `client.http.get('/api/theme')` restore (≠ JWT `user.theme` alone; theme stays in theme store after GET) + `post('/api/theme')` on toggle (optional in-memory `user.theme` patch; `error` + App `q-banner` on fail). Wired from `App.vue`.
- **`game`** (`stores/game.ts`, options store) — lobby + tourist room; seats/pieces/`remainingTurns`/`knowledge`/`finishPlace`/`deliveredKnowledge`/`deliveredAt`/`isBot`/`turnUntil`; HUD `knowledgeDelivered`/`knowledgePieces` + private `knowledgeOutcome`/`knowledgeSynced`; getter `knowledgeStandings`; `canSendEndTurn` always false; `createGame({ maxSeats, opponentMode })` no density; `sendMove`/`sendRescue`/`sendReturnFromFinish`/`sendPeekPlace`/`sendPeekSubmit`/`sendReady`/`sendSay`/`sendTrainingPause` (local `trainingPauseActive`; leave/detach always clear while room live — SC-GAMEON-15)
- **`support`** (`stores/support.ts`, setup store) — HTTP create/list/detail/message/close + staff list/take/status + admin users/role; `change_pack` requires `packId` (SC-SUP-28); `loading` / `error` + page `q-banner` pattern.
- **`content`** (`stores/content.ts`, setup store) — HTTP catalog / collection / `listMyModeration` / live (`inCollection`, `inCatalog`) / working-copy draft (`/draft` = creator unpublished) / unified `submitPack` / add-task-set / staff lock + `staffSavePack` / `isStaffEditSessionNavigation` (cards↔tasks keep lock) / `unpublishPack` / `republishPack` / `unpublishTaskSet` / `republishTaskSet` / `needsRevisionRequest` / `cancelRequest` / `loadModeration` / `postModerationMessage` / author delete unpublished; open = pending\|needs_revision; cascade yellow helpers + Editor/Tasks `cascade-gap-outline` / question slot chips / add-task-set thread / live set summary + drill-in (SC-PACK-126…133); no personal drafts / stale rebase; `loading` / `error` + page `q-banner` (quiet autosave; `pack_unpublished` / `last_published_task_set`).
- **`maps`** (`stores/maps.ts`, setup store) — content maps HTTP / paint; see meta `work-with-stores/maps.md`.
- **`lobbyOnboarding`** (`stores/lobbyOnboarding.ts`, setup store) — device-local per-hint progress (`ht-lobby-onboarding` `{ doneHints }`); `isFullyComplete` (+ alias `lobbyCompleted`) / session `activeHintId` + `tourStarted`; `markHintDone` / `markCompleted` / `clearActiveHintId` / `markTourStarted` / `reset` / `onTourDestroyed` (dismiss ≠ full complete); couples `gameOnboarding` on Already know / Complete / Repeat; no HTTP (SC-ONBOARD-09).
- **`gameOnboarding`** (`stores/gameOnboarding.ts`, setup store) — device-local bundle progress (`ht-game-onboarding` `{ doneBundles }`); `isFullyComplete` / session `activeBundleId`; `markBundleDone` / `markAllDone` / `clear` / `onTourDestroyed` (mid-dismiss ≠ done); GamePage Driver + Lobby people gate; no HTTP (SC-GAMEON-01).
- **`counter`** (`stores/example-store.ts`) — Quasar scaffold; not used by the game flow.

## Realtime / HTTP Layer

- `src/boot/colyseus.ts` - `new Client(import.meta.env.VITE_COLYSEUS_URL)`.
- Auth and rooms go through that client (no separate axios layer).
- Lobby listing uses LobbyRoom messages (`rooms` / `+` / `-`); HTTP list is fallback only.
- Production defaults point at `api.happy-tourist.ru` (WSS/HTTPS); local defaults `localhost:2567`.

## Errors, Requests, Async

- Auth/game actions catch errors into store `error` string; pages show `q-banner`.
- Router blocks navigation until auth `ready`.
- Leaving a closed room is swallowed in `leaveGame`.
- `GamePage` calls `rejoinGame(roomId)` if Pinia lost the room (F5 / soft-fail / browser reopen): prefer `localStorage` reconnection token, then `joinById`; failed reconnect clears stale token; failed rejoin → lobby. Consented leave clears the token; store `consentedLeaving` blocks soft-drop auto-rejoin while App header leave clears the room.

## OpenSpec / Skills

Canonical OpenSpec and client skills live in **happy-tourist-meta**. Resolve meta via key `happy-tourist-meta` in [`project-map.md`](project-map.md).

| Path                                                                                        | Description                                                            |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [`happy-tourist-meta/docs/projects-map.md`](../happy-tourist-meta/docs/projects-map.md)     | Workspace / OpenSpec path map                                          |
| [`happy-tourist-meta/openspec/`](../happy-tourist-meta/openspec/)                           | Spec-driven workflow: `specs/` source of truth, `changes/` active work |
| [`happy-tourist-meta/openspec/config.yaml`](../happy-tourist-meta/openspec/config.yaml)     | Project context and rules                                              |
| [`happy-tourist-meta/.agents/skills/client/`](../happy-tourist-meta/.agents/skills/client/) | Client skills                                                          |
| [`happy-tourist-meta/.agents/skills/`](../happy-tourist-meta/.agents/skills/)               | OpenSpec skills                                                        |
| [`happy-tourist-meta/.agents/AGENTS.md`](../happy-tourist-meta/.agents/AGENTS.md)           | Full docs/skills index in meta                                         |
| [`happy-tourist-meta/AGENTS.md`](../happy-tourist-meta/AGENTS.md)                           | Meta always-on agent instructions                                      |

Runtime paths in skills (`src/…`) are relative to **this** client repo root; sibling server is `../happy-tourist-server`. Prefer meta skills over any leftover local `.agents/skills/`.

### Client skills index

| Skill                         | Use for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `colyseus-client`             | `client.http` + room messages (`move`/`rescue`/`returnFromFinish`/`peekPlace`/`peekSubmit`/`say`/`trainingPause` + private `knowledge` = `outcome` ± write-through; public schema `knowledge`/`deliveredKnowledge`/`deliveredAt`; `allJailWarning` inert; `allJailSkip` Notify; push/peek-open/endTurn retired; holes + grilles + catapult keys; not axios/BFF)                                                                                                                                                                                                                                                                                                                                                                                    |
| `client-align-code`           | Read-only requirements/codebase/test/regression audit (incl. async races + Quasar nested-slot/overlay hide)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `client-locate-change-points` | Where to edit/add (incl. content working copy / add-task-set beside «Задания» / never-live draft autosave+discard SC-PACK-264…268 / author draft lifecycle SC-PACK-269…275 / staff lock + cascade + soft-unpublish SC-PACK-126…136; portrait `PackTaskTile` + `taskFilledSlots` SC-PACK-278; compose dialogs SC-PACK-256…263/276…281 + peek mini-card pool; Vitest AnswerCompose/TaskCompose/AddTaskSetDraft/DraftLifecycle)                                                                                                                                                                                                                                                                                                                     |
| `client-verify-code`          | Branch diff vs all client code skills                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `client-work-with-auth`       | Colyseus Auth, forgot/cabinet/`emailVerified`, SPA confirm/reset + JSON, once-per-session verify reminder, `onChange`, `formatAuthError` OAuth; `authGuard` silent guest / fail→Lobby / Login direct-URL (meta topic `guards.md`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `client-work-with-errors`     | Store `error` + `q-banner` (pages + App theme), room `onError`; soft-drop gated by `consentedLeaving`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `client-work-with-structure`  | pages / components / boot (`theme`/`i18n`/`colyseus`/`driver`) / stores (incl. `lobbyOnboarding` + `gameOnboarding`) / assets placement (theme wordmarks 28px SC-BRAND-29/30 + icon-only session/leave SC-BRAND-31; Game status+list SC-PRESENCE-75 + `preloadGameImages` SC-BOARD-96 via meta `game.md`; `packs/pack-bg-*.jpg` + `app-page-bg` SC-BRAND-21 / grid underlay SC-PACK-285 / SC-BRAND-28; create=lobby SC-BRAND-27; `tiles/*.png` via `lib/tileSkins`; `board/*.png` illustrated GamePage affordances; content packs + AddTaskSet quiet autosave + top delete SC-PACK-264…266/274/275 + persisted Submit dirty SC-PACK-271 + portrait `PackTaskTile` SC-PACK-278 + compose SC-PACK-256…263/276…281 + CSV/tiles; cascade / soft-unpublish; no block UI) |
| `work-with-forms`             | LoginPage / ForgotPasswordPage / ResetPasswordPage / AccountPage icon-only logout SC-BRAND-32 / Support create (`change_pack` pack select) + content moderation reply `q-form` / rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `work-with-pages`             | Routes + `authGuard`; content packs/maps (meta `content-pages.md`); Lobby/Game shell (meta `shell.md`); Game training Driver bundles / `trainingPause` / frozen ring / catapult hold (meta `game-onboarding.md`); peek mini-card pool; support `change_pack`; no block UI                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `work-with-stores`            | Pinia `auth` / `theme` / `game` (`sendTrainingPause`) / `support` / `content` (packs — meta `content.md`; draft lifecycle `pack-lifecycle.md` SC-PACK-264…275) / `maps` / `lobbyOnboarding` + `gameOnboarding` (device progress, no HTTP)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `work-with-styles`            | Quasar Dark + GET/POST `/api/theme`, theme wordmarks 28px / toolbar 40 SC-BRAND-29/30 + catalog chrome tokens + create=lobby SC-BRAND-27 + theme toggle, `.app-page-bg` SC-BRAND-21 (meta `theme.md`), muted chrome, board PNG skins/`tileSkins` + grille/catapult/presence HUD translucent α 0.78 SC-PRESENCE-34 (meta `board.md`); content `.cascade-gap-outline` + `.pack-card-grid` underlay SC-PACK-285 / SC-BRAND-28 + catalog `PackListCardTile` / `PackTaskSetCardTile` / portrait `PackTaskTile` SC-PACK-278 + compose width/dots SC-PACK-279/280 / `MapListCardTile` + lobby **`LobbyRoomCardTile`** shared `--pack-card-*` / metric rows SC-LOBBY-33/36 + peek/compose mini-card pool SC-PACK-260/277 (meta `pack-cards.md`)          |
| `work-with-localization`      | vue-i18n; auth-email RU; `support.*` / `lobby.*` (incl. `lobby.onboarding.*` welcomeBody + next/prev/done/complete + people gate + create `mapHint`…`taskSetsHint` SC-ONBOARD-10/11/20/22…24) / `content.*` (packs; `deleteAddTaskSetDraft*` / `addTaskSetDraftStatus` / `submitHintNotDirty` SC-PACK-264…275; card/badge keys) / `maps.*` / `game.onboarding.*` SC-GAMEON / `game.peekStatusFlash.*` SC-PRESENCE-36 / `game.standingsOpenAria` / `knowledgeStandingsProvisional`/`Final` («очков знаний» SC-FINISH-42) / game keys                                                                                                                                                                                                              |
| `work-with-lobby`             | Live LobbyRoom list; create-with-maxSeats + opponentMode (**no** density); quiet resubscribe; after tourist attach **`void unsubscribeLobby()`** (SC-LOBBY-05/37); listing **`LobbyRoomCardTile`** (topic `listing-cards.md`); onboarding overlay (topic `onboarding.md` — welcome + Driver + Complete/people gate SC-LOBBY-60…63 / couples `gameOnboarding` SC-ONBOARD-01…25; `@gfmois/vue3-driver`); header Support/Packs/Maps                                                                                                                                                                                                                                                                                                                 |
| `work-with-rooms`             | Room lifecycle (`_enterRoom` → attach → `void unsubscribeLobby`); tourist reconnect token; consented leave (brand-logo confirm in App header on Game; `sendTrainingPause(false)` while room live — SC-GAMEON-15)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `work-with-game-board`        | Board PNG skins + per-cell finish + stable `boardPieces` + open-on-land peek + sticky `.game-hud` α 0.78 + strip + grille/catapult anim (+ training hold SC-BOARD-100) + free rescue/return (**no** push/end-turn/peek-open) + public delivered on all avatars + board TL/strip TR carried + Material `lightbulb` + standings header status+list (`game-status-group` SC-PRESENCE-75) /modal (`GameKnowledgeStandingsTable`) + `preloadGameImages` SC-BOARD-96 + 60s ring (+ frozen under `trainingPause` SC-GAMEON-03) + Notify peek/`allJailSkip` + board-action spent SC-MOVE-110/128 (`turnUntil` re-arm) + say@12 + focus@3 + finish/cut modal + travel clip (`lib/travelClip`); `peekClose` → header flash + Notify; leave/status/standings via App; game training → meta `game-onboarding.md` |
| `work-with-env-deploy`        | `VITE_*`, hash router, GitHub Pages                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `work-with-test`              | Vitest + `@vue/test-utils` (catalog/lobby + HUD α0.78 + GameBoardWire + `travelClip` / GameFinishTravelClip + GamePresenceFocus public delivered/board TL/standings/focus@3/GamePresenceAi/Material lightbulb/turn ring/cut copy + «очков знаний» SC-FINISH-42 + `knowledgeStandings` lib/store + AppHeaderChrome standings SC-PRESENCE-75 + `preloadGameImages` SC-BOARD-96 + LobbyCreate opponentMode + people gate SC-LOBBY-60…63 + no density + lobby/game onboarding + LobbyPage/GameOnboarding (mock `useDriver`) SC-ONBOARD-01…25 / SC-GAMEON + `sendTrainingPause` + peekStatusFlash/`allJailSkip` Notify + board-action spent SC-MOVE-110/128 (`turnUntil` re-arm); leftover ∞/end-turn/push/density/all-jail modal/numeric finishPlace/`mdi-lightbulb` cases retired; meta topics) |

Typical Cursor chat workflow: `/opsx-explore` → `/opsx-propose` → artifact review → `/opsx-apply` → `/opsx-sync` → `/opsx-archive`. OpenSpec artifacts are created and archived in **happy-tourist-meta**, not in this repo.

Commands (`npm run lint`, `npm run typecheck`, `npm test`, `quasar dev`, `quasar build`) are run by the **agent** from this package root. Do not wait for user confirmation; fix failures before claiming done.

## Related Package

- [`../happy-tourist-server`](../happy-tourist-server) — Colyseus multiplayer server. Coordinate room names, schema, and move protocol; client assumes room type `tourist`, mirrors seats/pieces/`remainingTurns`/`knowledge`/`finishPlace`/`deliveredKnowledge`/`deliveredAt`/`phase`/`maxSeats`/`currentTurnSessionId`/`turnUntil`/traps, listens private `knowledge` (`outcome?` ± write-through; schema authoritative for scores), renders unfinished pieces + grille/catapult overlays + dual presence rings + public board/avatar/strip knowledge + standings + focus@3 + rescue/return chrome only in `playing` for eligible seats, and sends via `sendMove` / `sendRescue` / `sendReturnFromFinish` / `sendPeekPlace` / `sendPeekSubmit` / `sendReady` / `sendTrainingPause`. Create `{ maxSeats, opponentMode }` (no density). Leave + match status + standings list in App header on Game.
