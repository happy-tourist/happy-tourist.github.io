<template>
  <q-page class="q-pa-md column game-page">
    <div
      v-if="showCountdownOverlay"
      class="countdown-overlay"
      role="dialog"
      aria-live="assertive"
      :aria-label="$t('game.countdownSoon')"
    >
      <div class="countdown-overlay__card">
        <div class="countdown-overlay__title">{{ $t('game.countdownSoon') }}</div>
        <div class="countdown-overlay__seconds">{{ game.countdownRemaining }}</div>
      </div>
    </div>

    <!-- Full finish / penultimate cut: delivered knowledge; distinct i18n by outcome (SC-FINISH-31/32/34).
         Multi: live provisional/final place + shared standings table (D5/D6 / SC-FINISH-40/41). -->
    <q-dialog v-model="knowledgeModalOpen" persistent>
      <q-card style="min-width: 280px" data-testid="knowledge-delivered-modal">
        <q-card-section>
          <div class="text-h6 text-center">
            {{ $t(knowledgeModalI18nKey, { n: game.knowledgeDelivered }) }}
          </div>
          <div
            v-if="showKnowledgeStandingsInModal && knowledgeStandingsPlaceLineKey"
            class="text-body1 text-center q-mt-sm"
            data-test-id="knowledge-standings-place"
          >
            {{
              $t(knowledgeStandingsPlaceLineKey, {
                place: localStandingsPlace,
                n: game.knowledgeDelivered,
              })
            }}
          </div>
          <GameKnowledgeStandingsTable v-if="showKnowledgeStandingsInModal" class="q-mt-md" />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn color="primary" :label="$t('game.knowledgeDeliveredModalOk')" v-close-popup />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- Shared peek modal — dots+badge, growing strip, shuffled pool (SC-BOARD-46/49/50…54/89…92). -->
    <q-dialog :model-value="Boolean(game.openPeek)" persistent>
      <q-card class="peek-modal-card peek-chrome" data-test-id="game-onboarding-peek-window">
        <q-card-section class="peek-modal-body">
          <div class="peek-diff-header" data-testid="peek-diff-header">
            <div
              class="peek-diff-dots"
              :data-diff="String(peekDifficultyLevel)"
              data-testid="peek-diff-dots"
              aria-hidden="true"
            >
              <span
                v-for="dotIndex in 3"
                :key="`peek-dot-${dotIndex}`"
                class="peek-diff-dot"
                :class="{ 'peek-diff-dot--filled': dotIndex <= peekDifficultyLevel }"
              />
            </div>
            <span
              class="peek-diff-badge"
              :data-diff="String(peekDifficultyLevel)"
              data-testid="peek-diff-badge"
            >
              {{ peekDifficultyBadgeLabel }}
            </span>
          </div>
          <div class="peek-question" data-testid="peek-question">
            {{ game.openPeek?.question || $t('game.peekQuestionFallback') }}
          </div>
          <div ref="peekSlotsEl" class="peek-slots" data-testid="peek-slots">
            <div
              v-for="(placement, slotIndex) in peekSlotPlacements"
              :key="`peek-slot-${slotIndex}-${placement}`"
              class="peek-slot peek-slot--portrait peek-slot--filled"
              :class="{ 'peek-slot--interactive': isPeekOwner }"
              data-testid="peek-slot"
              @click="onPeekSlotClick(slotIndex)"
            >
              <span class="peek-slot__label">{{ answerCardPrimary(placement) }}</span>
              <span v-if="answerCardDescription(placement)" class="peek-slot__secondary">
                {{ answerCardDescription(placement) }}
              </span>
            </div>
          </div>
          <div class="peek-answer-pool" data-testid="peek-answer-pool">
            <div
              v-for="card in peekAnswerPoolCards"
              :key="`peek-ans-${card.id}`"
              class="peek-answer-mini"
              :class="{ 'peek-answer-mini--readonly': !isPeekOwner }"
              data-testid="peek-answer-chip"
              @click="onPeekAnswerClick(card.id)"
            >
              <span class="peek-answer-mini__primary">{{ card.content || card.id }}</span>
              <span v-if="card.description" class="peek-answer-mini__secondary">
                {{ card.description }}
              </span>
            </div>
          </div>
        </q-card-section>
        <q-card-actions v-if="isPeekOwner" class="peek-modal-actions">
          <q-btn
            class="peek-submit-btn full-width"
            color="primary"
            unelevated
            no-caps
            :label="$t('game.peekSubmit')"
            :disable="!canSubmitPeek"
            data-testid="peek-submit"
            @click="submitPeek"
          />
        </q-card-actions>
        <q-card-section
          v-else
          class="peek-spectator-hint text-caption text-center text-muted"
          data-testid="peek-spectator-hint"
        >
          {{ $t('game.peekSpectatorHint') }}
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- All-jail teleport modal retired (SC-MOVE-119 / block 8.8) — server waits on ticks. -->

    <q-banner
      v-if="game.error"
      class="bg-negative text-white q-mb-md"
      dense
      rounded
      style="max-width: 480px; width: 100%"
    >
      {{ game.error }}
    </q-banner>

    <!-- Board scrolls above sticky bottom HUD; opponents/spectator markers above board (SC-PRESENCE-02/03/22 / D2). -->
    <div class="game-board-region">
      <!-- Seated always reserves top band height (SC-PRESENCE-26); spectator only when markers exist. -->
      <div
        v-if="isSeatedViewer || topPresenceMarkers.length > 0"
        class="presence-row presence-row--top"
        aria-label="presence"
      >
        <div
          v-for="marker in topPresenceMarkers"
          :key="`top-presence-${marker.sessionId}`"
          class="presence-slot"
          :class="{ 'presence-slot--with-knowledge': showPresenceKnowledge }"
        >
          <div class="presence-marker">
            <q-circular-progress
              :min="0"
              :max="turnRingMax"
              :value="turnRingValue(marker)"
              :size="`${PRESENCE_OUTER_PX}px`"
              :thickness="0.12"
              :color="turnRingColor(marker)"
              :track-color="showTurnRing(marker) ? 'grey-4' : 'transparent'"
              class="presence-progress presence-progress--outer"
            />
            <q-circular-progress
              :min="0"
              :max="GRACE_SECONDS"
              :value="showGraceRing(marker) ? graceRemaining(marker.reconnectUntil) : 0"
              :size="`${PRESENCE_INNER_PX}px`"
              :thickness="0.18"
              :color="showGraceRing(marker) ? 'warning' : 'transparent'"
              :track-color="showGraceRing(marker) ? 'grey-4' : 'transparent'"
              class="presence-progress presence-progress--inner"
            />
            <img class="presence-avatar" :src="touristSrc(marker.touristId)" alt="" />
            <!-- Bot seat caption under avatar (SC-PRESENCE-60 / D4). -->
            <span
              v-if="marker.isBot"
              class="presence-ai-caption text-caption text-muted"
              data-test-id="presence-ai-caption"
            >
              {{ $t('game.presenceAi') }}
            </span>

            <!-- Top markers: bubbles stack down toward board (SC-SAY-11). -->
            <div class="say-bubbles say-bubbles--top" aria-live="polite">
              <div
                v-for="bubble in liveSaysFor(marker.sessionId)"
                :key="`say-top-${bubble.sessionId}-${bubble.at}-${bubble.presetId}`"
                class="say-bubble"
              >
                {{ $t(`game.say.${bubble.presetId}`) }}
              </div>
            </div>
          </div>
          <!-- Public delivered on every avatar (SC-PRESENCE-50/70/71). -->
          <div v-if="showPresenceKnowledge" class="presence-knowledge">
            <div
              class="knowledge-counter"
              data-testid="presence-knowledge-counter"
              :data-session-id="marker.sessionId"
              :aria-label="$t('game.knowledgeCounterAria')"
            >
              <q-icon
                name="lightbulb"
                size="16px"
                class="knowledge-counter__icon"
                aria-hidden="true"
              />
              <span class="knowledge-value">{{ marker.deliveredKnowledge }}</span>
            </div>
          </div>
        </div>
      </div>

      <div
        class="tourist-board"
        :class="{ 'tourist-board--interactive': isInteractive }"
        :style="tileSkinCssVars()"
      >
        <div
          v-for="(tile, i) in boardTiles"
          :key="`tile-${i}`"
          class="tile"
          :class="[
            `tile-${tile.kind}`,
            {
              'tile--selected': isTileSelected(tile),
              'tile--target': isTileTarget(tile),
              'tile--removed': tile.removed,
              'tile--flipped': Boolean(tile.difficulty),
            },
          ]"
          :style="tile.style"
          :data-test-id="tileOnboardingTestId(tile)"
          @click="onTileClick(tile)"
        >
          <span v-if="tile.difficulty" class="tile-difficulty">{{ tile.difficulty }}</span>
        </div>
        <!-- Moves tour: Chebyshev ±1 around selected tourist (not whole board). -->
        <div
          v-if="legalMovesOnboardingStyle"
          class="legal-moves-onboarding-highlight"
          data-test-id="game-onboarding-legal-moves"
          :style="legalMovesOnboardingStyle"
          aria-hidden="true"
        />
        <div
          v-for="piece in boardPieces"
          :key="`piece-${piece.sessionId}-${piece.pieceId}`"
          class="piece"
          :class="{
            'piece--own': isOwnPiece(piece) && !piece.disappearing && !piece.trapped,
            'piece--trapped': piece.trapped,
            'piece--no-transition': !pieceTransitionsReady || suppressPieceTransition(piece),
            'piece--disappearing': piece.disappearing,
          }"
          :style="pieceStyle(piece)"
          :data-test-id="isOwnPiece(piece) ? 'game-onboarding-own-piece' : undefined"
          @click.stop="onPieceClick(piece)"
          @transitionend="onPieceTransitionEnd($event)"
        >
          <img class="piece__img" :src="touristSrc(piece.touristId)" alt="" />
          <!-- Public yellow carried TL + lightbulb (SC-BOARD-95 / SC-PRESENCE-52/71). -->
          <span
            v-if="(piece.knowledge ?? 0) > 0 && !isCorrectKnowledgeOnboardingPiece(piece)"
            class="piece-badge piece-badge--knowledge"
            data-testid="piece-knowledge-badge"
          >
            <q-icon name="lightbulb" size="12px" aria-hidden="true" />
            {{ piece.knowledge }}
          </span>
        </div>
        <!-- Correct-tour step 3: stable TL knowledge badge (not bare tourist / missing v-if). -->
        <span
          v-if="correctKnowledgeOnboarding"
          class="piece-badge piece-badge--knowledge piece-badge--board-overlay knowledge-onboarding-highlight"
          data-test-id="game-onboarding-own-knowledge"
          data-testid="piece-knowledge-badge"
          :style="correctKnowledgeOnboarding.style"
          aria-hidden="true"
        >
          <q-icon name="lightbulb" size="12px" aria-hidden="true" />
          {{ correctKnowledgeOnboarding.n }}
        </span>
        <!-- Revealed holding grilles — drop/rise for all clients (SC-BOARD-17…19). -->
        <img
          v-for="grille in grilleOverlays"
          :key="`grille-${grille.key}`"
          class="grille-overlay"
          :class="{
            'grille-overlay--drop': grille.phase === 'drop',
            'grille-overlay--rise': grille.phase === 'rise',
          }"
          :src="grilleSrc"
          alt=""
          :style="grilleStyle(grille)"
        />
        <!-- Grille counter above grille overlay (sibling z-index — SC-BOARD-85). -->
        <span
          v-for="badge in boardGrilleBadges"
          :key="`grille-badge-${badge.key}`"
          class="piece-badge piece-badge--grille piece-badge--board-overlay"
          data-testid="piece-grille-badge"
          :style="boardGrilleBadgeStyle(badge)"
        >
          {{ badge.remainingTurns }}
        </span>
        <!-- Catapult reveal — sequential overlay; broken 450+450 hold (SC-BOARD-23…26). -->
        <img
          v-for="catapult in catapultOverlays"
          :key="`catapult-${catapult.key}`"
          class="catapult-overlay"
          :class="{
            'catapult-overlay--reveal': catapult.phase === 'fade',
            'catapult-overlay--intact': catapult.phase === 'intact',
            'catapult-overlay--broken-hold': catapult.phase === 'broken-hold',
            'catapult-overlay--vanish': catapult.phase === 'vanish',
          }"
          :src="catapult.showBroken ? catapultBrokenSrc : catapultSrc"
          alt=""
          :style="catapultStyle(catapult)"
        />
        <!-- Rescue over trapped when adj free before board action (SC-MOVE-113 UX). -->
        <button
          v-for="rescue in rescueAffordances"
          :key="`rescue-${rescue.pieceId}`"
          type="button"
          class="rescue-affordance"
          data-test-id="game-onboarding-rescue"
          :aria-label="$t('game.rescueAffordance')"
          :style="rescueAffordanceStyle(rescue)"
          @click.stop="onRescueClick(rescue.pieceId)"
        >
          <img class="board-action-icon" :src="boardRescueIcon" alt="" />
        </button>
      </div>
    </div>

    <!-- Sticky bottom HUD: seated own + strip only; spectator has no bottom presence (SC-PRESENCE-02/03/22). -->
    <div v-if="isSeatedViewer" class="game-hud game-hud--seated">
      <!-- Scroll wrapper (not the bar) so overflow-x does not clip say chrome (SC-SAY-15). -->
      <div class="game-hud__scroll">
        <div class="game-hud__bar game-hud__bar--seated">
          <template v-for="item in bottomHudItems" :key="item.key">
            <!-- touristsPerPlayer strip slots by piece id (SC-PIECE-09/52; D3).
                 No compact chip / q-menu (SC-PIECE-29/30 removed). -->
            <div
              v-if="item.kind === 'strip' && mySeat"
              class="my-tourist-strip"
              data-test-id="game-onboarding-strip"
            >
              <div
                class="my-tourist-slots"
                :class="{ 'my-tourist-slots--interactive': isInteractive }"
              >
                <div
                  v-for="pieceId in stripPieceIds"
                  :key="`strip-${pieceId}`"
                  class="my-tourist-slot"
                  :class="{
                    'my-tourist-slot--finished': isStripSlotFinished(pieceId),
                    'my-tourist-slot--dimmed': isStripSlotFinished(pieceId) && !canReturn(pieceId),
                    'my-tourist-slot--trapped': isStripSlotTrapped(pieceId),
                    'my-tourist-slot--selected':
                      selectedPieceId === pieceId && !isStripSlotFinished(pieceId),
                    'my-tourist-slot--returning': returningPieceId === pieceId,
                  }"
                  :data-test-id="
                    isStripSlotFinished(pieceId)
                      ? 'game-onboarding-finish-strip'
                      : 'game-onboarding-strip-piece'
                  "
                  @click="onStripSlotClick(pieceId)"
                >
                  <img
                    class="my-tourist-img"
                    :src="touristSrc(mySeat.touristId)"
                    :alt="`tourist ${pieceId}`"
                  />
                  <img
                    v-if="chromeGrillePhase(pieceId)"
                    class="my-tourist-chrome-grille"
                    :class="{
                      'my-tourist-chrome-grille--drop': chromeGrillePhase(pieceId) === 'drop',
                      'my-tourist-chrome-grille--rise': chromeGrillePhase(pieceId) === 'rise',
                    }"
                    :src="grilleSrc"
                    :style="chromeGrilleStyle"
                    alt=""
                  />
                  <img
                    v-if="isStripSlotFinished(pieceId)"
                    class="my-tourist-finish-icon"
                    :src="boardFlagIcon"
                    alt=""
                    :aria-label="$t('game.finishStripAria')"
                  />
                  <span
                    v-if="stripGrilleRemaining(pieceId) > 0"
                    class="piece-badge piece-badge--grille"
                    data-testid="strip-grille-badge"
                  >
                    {{ stripGrilleRemaining(pieceId) }}
                  </span>
                  <!-- Own strip TR yellow carried + lightbulb (SC-PRESENCE-52). -->
                  <span
                    v-if="stripPieceKnowledge(pieceId) > 0"
                    class="piece-badge piece-badge--knowledge"
                    data-testid="strip-knowledge-badge"
                  >
                    <q-icon name="lightbulb" size="12px" aria-hidden="true" />
                    {{ stripPieceKnowledge(pieceId) }}
                  </span>
                  <!-- Return over finished strip tourist — no confirm modal (SC-FINISH-13/16).
                       Finish-tour step keeps a visible anchor even when canReturn is false. -->
                  <button
                    v-if="canReturn(pieceId) || showFinishReturnOnboarding(pieceId)"
                    type="button"
                    class="return-affordance"
                    :class="{
                      'return-affordance--onboarding-only':
                        !canReturn(pieceId) && showFinishReturnOnboarding(pieceId),
                    }"
                    :data-test-id="
                      isFinishReturnOnboardingTarget(pieceId)
                        ? 'game-onboarding-return'
                        : undefined
                    "
                    :aria-label="$t('game.returnAffordance')"
                    :tabindex="canReturn(pieceId) ? 0 : -1"
                    @click.stop="onReturnAffordanceClick(pieceId)"
                  >
                    <img class="board-action-icon" :src="boardReturnIcon" alt="" />
                  </button>
                </div>
              </div>
            </div>

            <div v-else-if="item.kind === 'marker'" class="presence-slot presence-slot--own">
              <div
                class="presence-marker"
                :class="{
                  'presence-marker--sayable':
                    canSendSay(item.marker) ||
                    canShowReady(item.marker) ||
                    canShowFocusControl ||
                    showPresenceKnowledge,
                }"
              >
                <!-- Sibling rings + avatar (SC-PRESENCE-04/10/11/12/13).
                   Quasar default slot renders only with show-value — img must be sibling. -->
                <q-circular-progress
                  :min="0"
                  :max="turnRingMax"
                  :value="turnRingValue(item.marker)"
                  :size="`${PRESENCE_OUTER_PX}px`"
                  :thickness="0.12"
                  :color="turnRingColor(item.marker)"
                  :track-color="showTurnRing(item.marker) ? 'grey-4' : 'transparent'"
                  class="presence-progress presence-progress--outer"
                  data-test-id="game-onboarding-own-turn-ring"
                />
                <q-circular-progress
                  :min="0"
                  :max="GRACE_SECONDS"
                  :value="
                    showGraceRing(item.marker) ? graceRemaining(item.marker.reconnectUntil) : 0
                  "
                  :size="`${PRESENCE_INNER_PX}px`"
                  :thickness="0.18"
                  :color="showGraceRing(item.marker) ? 'warning' : 'transparent'"
                  :track-color="showGraceRing(item.marker) ? 'grey-4' : 'transparent'"
                  class="presence-progress presence-progress--inner"
                />
                <img class="presence-avatar" :src="touristSrc(item.marker.touristId)" alt="" />
                <!-- Bot seat caption under avatar (SC-PRESENCE-60 / D4) — same rules if mirrored in HUD. -->
                <span
                  v-if="item.marker.isBot"
                  class="presence-ai-caption text-caption text-muted"
                  data-test-id="presence-ai-caption"
                >
                  {{ $t('game.presenceAi') }}
                </span>

                <!-- Own bottom: bubbles stack up toward board (SC-SAY-12). -->
                <div class="say-bubbles say-bubbles--bottom" aria-live="polite">
                  <div
                    v-for="bubble in liveSaysFor(item.marker.sessionId)"
                    :key="`say-${bubble.sessionId}-${bubble.at}-${bubble.presetId}`"
                    class="say-bubble"
                  >
                    {{ $t(`game.say.${bubble.presetId}`) }}
                  </div>
                </div>

                <!-- Ready top-left own only (SC-PRESENCE-14); no finish-place badge (SC-PRESENCE-56). -->
                <button
                  v-if="canShowReady(item.marker)"
                  type="button"
                  class="ready-affordance"
                  :aria-label="$t('game.readyButton')"
                  @click.stop="onReadyClick"
                >
                  {{ $t('game.readyButton') }}
                </button>

                <!-- Say top-center / 12 o’clock own only (SC-PRESENCE-14 / SC-SAY-07) -->
                <button
                  v-if="canSendSay(item.marker)"
                  type="button"
                  class="say-affordance"
                  :aria-label="$t('game.say.affordance')"
                  @click.stop="toggleSayPicker"
                >
                  <img class="board-action-icon" :src="boardSayIcon" alt="" />
                </button>

                <!-- Focus at former end-turn slot / 3 o’clock (SC-PRESENCE-53/30/55). -->
                <button
                  v-if="canShowFocusControl"
                  type="button"
                  class="focus-affordance"
                  data-test-id="focus-actionable"
                  :aria-label="$t('game.focusActionable')"
                  @click.stop="onFocusActionableClick"
                >
                  <img class="board-action-icon" :src="boardFocusIcon" alt="" />
                </button>

                <div
                  v-if="sayPickerOpen && canSendSay(item.marker)"
                  class="say-picker"
                  role="menu"
                  @click.stop
                >
                  <button
                    v-for="presetId in SAY_PRESET_IDS"
                    :key="presetId"
                    type="button"
                    class="say-picker__btn"
                    role="menuitem"
                    @click="chooseSayPreset(presetId)"
                  >
                    {{ $t(`game.say.${presetId}`) }}
                  </button>
                </div>
              </div>

              <!-- Own delivered + lightbulb to the right (SC-PRESENCE-50/51/70). -->
              <div v-if="showPresenceKnowledge" class="presence-knowledge">
                <div
                  class="knowledge-counter"
                  data-testid="knowledge-counter"
                  :aria-label="$t('game.knowledgeCounterAria')"
                >
                  <q-icon
                    name="lightbulb"
                    size="16px"
                    class="knowledge-counter__icon"
                    aria-hidden="true"
                  />
                  <span class="knowledge-value">{{ game.knowledgeDelivered }}</span>
                  <span
                    v-for="fall in knowledgeFalls"
                    :key="`knowledge-fall-${fall.id}`"
                    class="budget-fall"
                    aria-hidden="true"
                  >
                    +{{ fall.n }}
                  </span>
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>

    <!-- Game onboarding Driver hosts (design D2) — remount via driveSegmentKey. -->
    <span
      v-for="(step, index) in driveSegmentSteps"
      :key="`${driveSegmentKey}-${step.stepId}`"
      v-driver-step="activeDriverSteps[index]"
      class="game-onboarding-step-host"
      aria-hidden="true"
      data-test-id="game-onboarding-step-host"
      :data-step-id="step.stepId"
    />
  </q-page>
</template>

<script setup lang="ts">
import { useDriver } from '@gfmois/vue3-driver';
import type { Driver, DriveStep, HookOpts } from 'driver.js';
import { storeToRefs } from 'pinia';
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

import tourist1 from '@/assets/tourists/tourist1.png';
import tourist2 from '@/assets/tourists/tourist2.png';
import tourist3 from '@/assets/tourists/tourist3.png';
import tourist4 from '@/assets/tourists/tourist4.png';
import grilleSrc from '@/assets/grilles/grille.png';
import catapultSrc from '@/assets/catapults/catapult.png';
import catapultBrokenSrc from '@/assets/catapults/catapult-broken.png';
import boardReturnIcon from '@/assets/board/return.png';
import boardFlagIcon from '@/assets/board/flag.png';
import boardFocusIcon from '@/assets/board/focus.png';
import boardRescueIcon from '@/assets/board/rescue.png';
import boardSayIcon from '@/assets/board/say.png';
// peek.png / push.png / end-turn.png retired (SC-BOARD-84 / SC-MOVE-114 / SC-PRESENCE-55).
import GameKnowledgeStandingsTable from '@/components/GameKnowledgeStandingsTable.vue';
import { setActiveDriverScope } from '@/lib/activeDriverScope';
import {
  buildBoardTiles as buildTilesFromGrid,
  parseBoardGeometry,
  type BoardTile as GeoBoardTile,
} from '@/lib/boardGeometry';
import {
  BOARD_CENTER,
  pickNearestActionablePieceId,
  type ActionableCandidate,
} from '@/lib/focusActionable';
import { stepsForBundle, type GameOnboardingStepDef } from '@/lib/gameOnboardingSteps';
import {
  registerGameTourDestroyCleanup,
  registerGameTourOverlayAdvance,
} from '@/lib/gameOnboardingTourBridge';
import { preloadGameImages } from '@/lib/preloadGameImages';
import { tileSkinCssVars } from '@/lib/tileSkins';
import {
  travelClipIsDisappearing,
  travelClipPaintCell,
  type TravelClip,
  type TravelClipKind,
} from '@/lib/travelClip';
import {
  useGameStore,
  countEligibleSeats,
  type GamePiece,
  type GameSeat,
  type SayEvent,
  type SayPresetId,
  SAY_TTL_MS,
  isFinishedPiece,
  turnRemainingSeconds,
} from '@/stores/game';
import { useGameOnboardingStore, type GameOnboardingBundleId } from '@/stores/gameOnboarding';

/** Reconnect grace length (seconds) — matches server / design D1. */
const GRACE_SECONDS = 30;

/** Piece travel animation (D6) — matches CSS transition on `.piece`. */
const MOVE_ANIM_MS = 250;
/**
 * After move travel ends, keep pipeline lock briefly so server paced trap reveal
 * (MOVE_ANIM_MS then holding/revealing sync) can own busy without a click gap (D4).
 */
const PIPELINE_SETTLE_MS = 600;
/**
 * Enter-center finish slide (move/catapult→center) — matches `.piece--disappearing`
 * left/top (D13 / SC-FINISH-01/17/19). Ordinary board moves stay on MOVE_ANIM_MS.
 */
const FINISH_TRAVEL_MS = 550;
/** Fade after finish slide; CSS delay = FINISH_TRAVEL_MS (D13 / SC-FINISH-01). */
const FINISH_FADE_MS = 300;
/** Grille drop / rise animation — board + chrome (SC-BOARD-18/19/21, SC-PIECE-31). */
const GRILLE_ANIM_MS = 1000;
/** Successful catapult fade in→out (SC-BOARD-23 / D2). */
const CATAPULT_ANIM_MS = 1500;
/** Broken timeline holds: intact then broken (SC-BOARD-24 / D2). */
const CATAPULT_BROKEN_HOLD_MS = 450;
/** Broken vanish fade after second hold (SC-BOARD-24 / D2). */
const CATAPULT_BROKEN_VANISH_MS = 300;

const TOURIST_SRC: Record<number, string> = {
  1: tourist1,
  2: tourist2,
  3: tourist3,
  4: tourist4,
};

/**
 * Presence chrome sizes (SC-PRESENCE-11/13): avatar matches strip tourist (72px);
 * rings scale around avatar; reserved marker box = outer ring.
 */
const PRESENCE_OUTER_PX = 96;
const PRESENCE_INNER_PX = 84;

/** Whitelist preset ids for picker — display copy via i18n `game.say.*` (ready via sendReady). */
const SAY_PRESET_IDS: readonly SayPresetId[] = ['hello', 'luck'];

type BoardTile = GeoBoardTile;

/** +N fall into avatar knowledge counter (SC-PRESENCE-51). */
interface KnowledgeFall {
  id: number;
  n: number;
}

interface BoardPiece {
  sessionId: string;
  touristId: number;
  pieceId: string;
  row: number;
  col: number;
  /** Synced trap flag — visible under grille (SC-PIECE-27). */
  trapped?: boolean;
  /** Public grille countdown (SC-BOARD-85). */
  remainingTurns?: number;
  /** Public carried knowledge for board TL badge (SC-BOARD-95 / SC-PRESENCE-71). */
  knowledge?: number;
  /** True while slide+fade after finish — still in DOM, not selectable. */
  disappearing?: boolean;
}

type GrillePhase = 'drop' | 'hold' | 'rise';

interface GrilleOverlay {
  key: string;
  row: number;
  col: number;
  phase: GrillePhase;
}

/** Catapult overlay phase — successful fade vs broken hold timeline (SC-BOARD-23/24). */
type CatapultOverlayPhase = 'fade' | 'intact' | 'broken-hold' | 'vanish';

/** Short-lived catapult reveal overlay (SC-BOARD-22…24). */
interface CatapultOverlay {
  key: string;
  row: number;
  col: number;
  /** Server marked no fling dest — broken art after intact hold. */
  broken: boolean;
  /** True after swap to broken artwork. */
  showBroken: boolean;
  phase: CatapultOverlayPhase;
}

/** One step in sequential catapult presentation queue (SC-BOARD-26/28). */
interface CatapultQueueItem {
  key: string;
  row: number;
  col: number;
  broken: boolean;
  /** Null when attribution failed — still show overlay (D13, no silent skip). */
  pieceKey: string | null;
  /**
   * Visual cell before land onto the catapult (SC-BOARD-28).
   * Null = already on cell / unknown — no fake step.
   */
  landFrom: Cell | null;
  /** After vanish: travel here; null if broken / stay / no piece. */
  travelTo: Cell | null;
  /** Center finish after vanish + travel (SC-FINISH-19). */
  finishes: boolean;
}

interface RescueAffordance {
  pieceId: string;
  row: number;
  col: number;
}

/** Occupied-seat presence marker (top row and/or bottom HUD). */
interface PresenceMarker {
  sessionId: string;
  touristId: number;
  connected: boolean;
  reconnectUntil: number;
  /** Synced current-turn seat (SC-MOVE-01 indicator). */
  isCurrentTurn: boolean;
  /** Finish place; 0 = none (SC-PRESENCE-06/07). */
  finishPlace: number;
  /** Synced AI seat — caption under avatar (SC-PRESENCE-60 / D4). */
  isBot: boolean;
  /** Public delivered total for avatar counter (SC-PRESENCE-50/70). */
  deliveredKnowledge: number;
}

/** Bottom HUD items: seated own marker + optional strip (SC-PRESENCE-02/22). */
type HudItem =
  { kind: 'marker'; key: string; marker: PresenceMarker } | { kind: 'strip'; key: 'strip' };

interface Cell {
  row: number;
  col: number;
}

function cellKey(row: number, col: number): string {
  return `${row},${col}`;
}

function isPlayableCell(row: number, col: number): boolean {
  return boardGeometry.value.isPlayable(row, col);
}

function isCenterCell(row: number, col: number): boolean {
  return boardGeometry.value.isCenter(row, col);
}

function chebyshevDistance(a: Cell, b: Cell): number {
  return Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));
}

function parseCellKey(key: string): Cell | null {
  const parts = key.split(',');
  if (parts.length !== 2) {
    return null;
  }
  const row = Number(parts[0]);
  const col = Number(parts[1]);
  if (!Number.isInteger(row) || !Number.isInteger(col)) {
    return null;
  }
  return { row, col };
}

function touristSrc(touristId: number): string {
  return TOURIST_SRC[touristId] ?? tourist1;
}

const { t } = useI18n();
const game = useGameStore();
const gameOnboarding = useGameOnboardingStore();
const driver = useDriver();
const {
  mySeat,
  isMyTurn,
  turnUntil,
  canSendReady,
  isPlaying,
  isMySeatFinished,
  isMySeatTimeExpired,
  myFinishedStripPieceIds,
  isPeekOwner,
} = storeToRefs(game);

/** Active Driver segment for a game training bundle (design D2). */
const driveSegmentSteps = ref<GameOnboardingStepDef[]>([]);
const driveSegmentKey = ref(0);
const driveBundleId = ref<GameOnboardingBundleId | null>(null);
/** Prevent overlapping startBundle from parallel watchers. */
let gameHintStartLocked = false;
/** Queued bundles waiting while another tour is active. */
const pendingGameBundles = ref<GameOnboardingBundleId[]>([]);
/** Held catapult queue while catapult training bundle is active (D5 / SC-BOARD-100). */
const catapultTrainingHoldItems = ref<CatapultQueueItem[] | null>(null);
const catapultTrainingHoldKey = ref<string | null>(null);
/**
 * Frozen outer-ring seconds while training pause parks `turnUntil=0` (design D3).
 * Captured when pause starts; cleared when pause ends.
 */
const frozenTurnRingSeconds = ref<number | null>(null);

/** Synced map grid → geometry (SC-BOARD-01/40); fallback until first sync. */
const boardGeometry = computed(() => parseBoardGeometry(game.grid));
const CENTER_CELLS = computed(() => boardGeometry.value.centerCells);

/** Nearest of center cells to `to` (Chebyshev; tie lower row, then col — SC-FINISH-15). */
function nearestCenterCell(to: Cell): Cell {
  const centers = CENTER_CELLS.value;
  if (centers.length === 0) {
    return { row: 4, col: 4 };
  }
  let best: Cell = { row: centers[0]!.row, col: centers[0]!.col };
  let bestDist = Infinity;
  for (const c of centers) {
    const d = chebyshevDistance(c, to);
    if (
      d < bestDist ||
      (d === bestDist && (c.row < best.row || (c.row === best.row && c.col < best.col)))
    ) {
      bestDist = d;
      best = { row: c.row, col: c.col };
    }
  }
  return best;
}

/**
 * Ring around finish cells (incl. diagonal) — mirrors server center ring
 * (SC-MOVE-57/58 / SC-FINISH-13).
 */
const CENTER_RING_CELLS = computed((): Cell[] => {
  const centers = CENTER_CELLS.value;
  const centerKeys = new Set(centers.map((c) => cellKey(c.row, c.col)));
  const ring = new Map<string, Cell>();
  for (const center of centers) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) {
          continue;
        }
        const row = center.row + dr;
        const col = center.col + dc;
        const key = cellKey(row, col);
        if (centerKeys.has(key) || !isPlayableCell(row, col)) {
          continue;
        }
        ring.set(key, { row, col });
      }
    }
  }
  return [...ring.values()];
});
const route = useRoute('game');
const router = useRouter();

/** Local selection — only meaningful on own turn (D5). */
const selectedPieceId = ref<string | null>(null);
/** Last own peek piece / cell — correct empty-cell + knowledge anchors. */
const lastOwnPeekPieceId = ref<string | null>(null);
const lastOwnPeekReward = ref(0);
const lastOwnPeekRow = ref<number | null>(null);
const lastOwnPeekCol = ref<number | null>(null);
/** Finished strip return mode — pick a center-ring cell (SC-FINISH-13). */
const returningPieceId = ref<string | null>(null);
/**
 * Optimistic local mirror of server boardActionUsed (D3 / SC-MOVE-110 / D11).
 * Set when sendMove / sendReturnFromFinish returns true; clear when turn leaves us
 * or synchronized turnUntil is re-armed while we remain current (SC-MOVE-128).
 */
const boardActionSpent = ref(false);
/** Pre-send cell for optional silent-reject recover after pipeline settle. */
const boardActionPreCell = ref<{ pieceId: string; row: number; col: number } | null>(null);
/** Ignore clicks while own piece travel / rescue approach animates (SC-MOVE-15). */
const moveAnimating = ref(false);
/**
 * Intent / gap lock: set before sendMove (and rescue/return); bridges
 * intent→send and move→catapult/grille until visual presentation owns busy (D4 / SC-BOARD-27).
 */
const boardPipelineLock = ref(false);
let pipelineSettleTimer: ReturnType<typeof setTimeout> | undefined;
/** Skip first paint transition so pieces do not fly from 0,0. */
const pieceTransitionsReady = ref(false);
/**
 * Presentation-owned finish/return travel clip (design D1/D4 / SC-FINISH-15/35/36).
 * Sync `finished`/coords confirm after clip ends — do not reconstruct from rAF clear.
 */
const travelClipByKey = ref(new Map<string, TravelClip>());
/** Timers advancing clip phases / clearing (keyed by pieceKey). */
const travelClipTimers = new Map<string, ReturnType<typeof setTimeout>>();
/**
 * Last non-center board cell per piece — mirror only for observed чужой finish `from` (D2/D3).
 * Not a paint override.
 */
const lastKnownBoardCellByKey = ref(new Map<string, Cell>());
/** Own-marker preset picker open (SC-SAY-07). */
const sayPickerOpen = ref(false);
/** Delivered-knowledge outcome modal on finishPlace 0→1 (SC-FINISH-31/34; D8). */
const knowledgeModalOpen = ref(false);

/** Distinct finish vs cut copy from private `knowledge.outcome` (SC-FINISH-31/32/34). */
const knowledgeModalI18nKey = computed(() =>
  game.knowledgeOutcome === 'cut'
    ? 'game.knowledgeDeliveredModalCut'
    : 'game.knowledgeDeliveredModal',
);

/** Embed standings only for multi rooms (D5 / SC-FINISH-33). */
const showKnowledgeStandingsInModal = computed(() => Number(game.maxSeats) >= 2);

/**
 * Live 1-based place from public standings for the local seat (D6 / SC-FINISH-34/40).
 * Not schema `finishPlace`.
 */
const localStandingsPlace = computed(() => {
  const idx = game.knowledgeStandings.findIndex((s) => s.sessionId === game.sessionId);
  return idx >= 0 ? idx + 1 : 0;
});

/**
 * Provisional while any other eligible seat remains; final when party over (D6).
 * Live-bound so same-tick penultimate cut drops «пока».
 */
const knowledgeStandingsPlaceLineKey = computed(() => {
  if (!showKnowledgeStandingsInModal.value || localStandingsPlace.value < 1) {
    return null;
  }
  return countEligibleSeats(game.seats) >= 1
    ? 'game.knowledgeStandingsProvisional'
    : 'game.knowledgeStandingsFinal';
});

/** Revealed grille overlays with drop/rise phases (SC-BOARD-18/19). */
const grilleOverlays = ref<GrilleOverlay[]>([]);
const grilleTimers = new Map<string, ReturnType<typeof setTimeout>>();
/**
 * Holding grille keys deferred until catapult hop queue idle (SC-BOARD-29/30).
 * Prevents early empty grille on final cell during prior catapult presentation.
 */
const pendingGrilleDropKeys = ref(new Set<string>());
/** Strip-slot grille phases keyed by side (SC-PIECE-31) — same timing as board. */
const chromeGrilleByPieceId = ref<Partial<Record<string, GrillePhase>>>({});
const chromeGrilleTimers = new Map<string, ReturnType<typeof setTimeout>>();
const chromeGrilleStyle = { '--grille-anim-ms': `${GRILLE_ANIM_MS}ms` };
/** Catapult overlays — only the active queue item (SC-BOARD-23…26). */
const catapultOverlays = ref<CatapultOverlay[]>([]);
/** Keys already enqueued/played this room (avoid re-play when sync clears/re-adds). */
const catapultEnqueuedKeys = new Set<string>();
/** Sequential presentation queue — no chain cap (SC-BOARD-26). */
const catapultQueue: CatapultQueueItem[] = [];
let catapultPlaying = false;
/** Reactive busy flag for queue / active play (SC-BOARD-27). */
const catapultPresentationBusy = ref(false);
/** Pin piece on catapult cell while overlay runs (SC-BOARD-25). */
const catapultPinByPieceKey = ref(new Map<string, Cell>());
/**
 * Intermediate visual cell during chain travel when sync is already past that cell.
 */
const catapultVisualByKey = ref(new Map<string, Cell>());
/** Skip CSS travel while snapping to pin / intermediate (SC-BOARD-25). */
const suppressPieceTransitionKeys = ref(new Set<string>());
/** True while deferred fling travel runs after vanish. */
const flingTravelActive = ref(false);
const catapultDelayTimers = new Set<ReturnType<typeof setTimeout>>();
/** Temporary rescuer slide toward trapped cell (D5 — server coords unchanged). */
const rescueAnimOverride = ref<{
  sessionId: string;
  pieceId: string;
  row: number;
  col: number;
} | null>(null);

/** +N fall into knowledge counter when delivered grows (SC-PRESENCE-51). */
const knowledgeFalls = ref<KnowledgeFall[]>([]);
let knowledgeFallSeq = 0;
const knowledgeFallTimers = new Map<number, ReturnType<typeof setTimeout>>();
/** Local +N fall duration ≈ 2s (SC-PRESENCE-51); keep in sync with `.budget-fall` CSS. */
const KNOWLEDGE_FALL_MS = 2000;

let moveAnimTimer: ReturnType<typeof setTimeout> | undefined;
/** Clock tick so offline grace rings animate from reconnectUntil. */
const nowMs = ref(Date.now());
let graceTick: ReturnType<typeof setInterval> | undefined;

/** Avoid overlapping remount / soft-fail rejoin attempts. */
let rejoinInFlight = false;

/** Synced removed task keys as a Set for O(1) hole checks. */
const removedTaskKeySet = computed(() => new Set(game.removedTaskKeys));

/** Board tiles with removed `*` as transparent holes (still in DOM for targets). */
const boardTiles = computed((): BoardTile[] => {
  const removed = removedTaskKeySet.value;
  const flippedByKey = new Map(game.flippedCells.map((c) => [c.key, c.difficulty] as const));
  return buildTilesFromGrid(game.grid).map((tile) => {
    if (tile.kind !== 'task') {
      return tile;
    }
    const key = cellKey(tile.row, tile.col);
    if (removed.has(key)) {
      return { ...tile, removed: true };
    }
    const difficulty = flippedByKey.get(key);
    return difficulty ? { ...tile, difficulty } : tile;
  });
});

function pieceKey(sessionId: string, pieceId: string): string {
  return `${sessionId}:${pieceId}`;
}

/**
 * Landing targets: playable grid cell (SC-BOARD-15 / SC-MOVE-49).
 * Removed task holes stay landable; layout never-playable stays out.
 */
function isLandableCell(row: number, col: number): boolean {
  return isPlayableCell(row, col);
}

/** Strip slots = own pieces ordered by piece id (SC-PIECE-09/52). */
const stripPieceIds = computed((): string[] => {
  if (!mySeat.value) {
    return [];
  }
  return mySeat.value.pieces.map((p) => p.pieceId);
});

/** Public delivered beside every occupied avatar while playing (SC-PRESENCE-50/70). */
const showPresenceKnowledge = computed((): boolean => isPlaying.value && game.seats.length > 0);

function pushKnowledgeFall(delta: number) {
  if (delta <= 0) {
    return;
  }
  const id = ++knowledgeFallSeq;
  const entry: KnowledgeFall = { id, n: delta };
  knowledgeFalls.value = [...knowledgeFalls.value, entry];
  knowledgeFallTimers.set(
    id,
    setTimeout(() => {
      knowledgeFallTimers.delete(id);
      knowledgeFalls.value = knowledgeFalls.value.filter((f) => f.id !== id);
    }, KNOWLEDGE_FALL_MS),
  );
}

function isStripSlotFinished(pieceId: string): boolean {
  return myFinishedStripPieceIds.value.includes(pieceId);
}

function isStripSlotTrapped(pieceId: string): boolean {
  const piece = mySeat.value?.pieces.find((p) => p.pieceId === pieceId);
  return Boolean(piece && piece.trapped && !piece.finished);
}

/** Personal strip only after pieces materialize (SC-PIECE-17). */
const hasOwnPieces = computed(() => Boolean(mySeat.value && mySeat.value.pieces.length > 0));

/**
 * Flat board overlay in stable seat/piece order (D6 / SC-FINISH-38):
 * unfinished always; finished while (a) finish/return travel clip or
 * (b) catapult-owned pre-clip (D3 / SC-FINISH-36/37). Mid-join finished
 * without clip/ownership omitted. Single pass so own unfinished→finished
 * mid-clip does not migrate shelves and abort CSS slide+fade.
 */
const boardPieces = computed((): BoardPiece[] => {
  const out: BoardPiece[] = [];
  const clips = travelClipByKey.value;

  for (const seat of game.seats) {
    for (const piece of seat.pieces) {
      const key = pieceKey(seat.sessionId, piece.pieceId);
      const clip = clips.get(key);
      // Finished: keep only while (a) travel clip or (b) catapult-owned pre-clip.
      if (piece.finished && !clip && !catapultOwnsPiece(key)) {
        continue;
      }
      out.push({
        sessionId: seat.sessionId,
        touristId: seat.touristId,
        pieceId: piece.pieceId,
        row: piece.row,
        col: piece.col,
        // Finished rows never show trap chrome; own click may clip before sync finished.
        trapped: piece.finished ? false : piece.trapped,
        remainingTurns: piece.finished ? 0 : (piece.remainingTurns ?? 0),
        knowledge: piece.finished ? 0 : (piece.knowledge ?? 0),
        disappearing: Boolean(clip && travelClipIsDisappearing(clip)),
      });
    }
  }
  return out;
});

/**
 * Visual presentation only (no intent lock) — used to decide when pipeline settle can release.
 * Grille: drop/rise busy; settled `hold` alone does not lock so rescue remains possible after
 * the trap presentation budget (server `GRILLE_ANIM_MS` then idle). Pipeline lock bridges
 * move→drop so there is no unlock flash before hold appears (D4 / SC-BOARD-27).
 */
function hasVisualBoardPresentation(): boolean {
  if (moveAnimating.value || flingTravelActive.value || catapultPresentationBusy.value) {
    return true;
  }
  if (pendingGrilleDropKeys.value.size > 0) {
    return true;
  }
  if (catapultPinByPieceKey.value.size > 0 || catapultVisualByKey.value.size > 0) {
    return true;
  }
  if (catapultOverlays.value.length > 0) {
    return true;
  }
  // drop / rise (hold after drop settle unlocks for rescue; pipeline lock covers into drop)
  if (grilleOverlays.value.some((g) => g.phase === 'drop' || g.phase === 'rise')) {
    return true;
  }
  if (travelClipByKey.value.size > 0) {
    return true;
  }
  return false;
}

function clearPipelineSettleTimer() {
  if (pipelineSettleTimer !== undefined) {
    clearTimeout(pipelineSettleTimer);
    pipelineSettleTimer = undefined;
  }
}

/** Intent lock before send (D4). */
function beginBoardPipelineLock() {
  clearPipelineSettleTimer();
  boardPipelineLock.value = true;
}

function releaseBoardPipelineLock() {
  clearPipelineSettleTimer();
  boardPipelineLock.value = false;
}

/**
 * After move travel may end before trap sync — keep lock briefly, then release if still idle.
 */
function scheduleBoardPipelineSettle() {
  clearPipelineSettleTimer();
  pipelineSettleTimer = setTimeout(() => {
    pipelineSettleTimer = undefined;
    if (!hasVisualBoardPresentation()) {
      boardPipelineLock.value = false;
      maybeRecoverSilentBoardActionReject();
    }
  }, PIPELINE_SETTLE_MS);
}

/**
 * Optional silent-reject recover (D3): if piece never left pre-send cell after settle,
 * clear local board-action spent so the player can retry.
 * Return: pre is the finished center cell — still finished there means reject
 * (do not store ring target as pre; that false-matches a successful return).
 */
function maybeRecoverSilentBoardActionReject() {
  const pre = boardActionPreCell.value;
  if (!boardActionSpent.value || !pre || !mySeat.value) {
    return;
  }
  const piece = mySeat.value.pieces.find((p) => p.pieceId === pre.pieceId);
  if (!piece || piece.row !== pre.row || piece.col !== pre.col) {
    return;
  }
  // Move/rescue: still unfinished on origin. Return: still finished on center pre.
  if (piece.finished && !isCenterCell(piece.row, piece.col)) {
    return;
  }
  const key = pieceKey(mySeat.value.sessionId, pre.pieceId);
  clearTravelClip(key);
  boardActionSpent.value = false;
  boardActionPreCell.value = null;
}

/** Clear optimistic spent + return-mode latch (turn leave / turnUntil re-arm). */
function clearBoardActionSpent() {
  boardActionSpent.value = false;
  boardActionPreCell.value = null;
  returningPieceId.value = null;
}

/**
 * Move chrome / submit only in playing; lock when finished, time-expired, board-action
 * spent, or any board presentation anim (SC-BOARD-27/29/30/32 / SC-MOVE-110).
 */
const isBoardBusy = computed(() => boardPipelineLock.value || hasVisualBoardPresentation());

const isInteractive = computed(
  () =>
    isPlaying.value &&
    isMyTurn.value &&
    !isMySeatFinished.value &&
    !isMySeatTimeExpired.value &&
    !boardActionSpent.value &&
    !isBoardBusy.value,
);

/** Fullscreen countdown for every client in the room (SC-START-08). */
const showCountdownOverlay = computed(() => game.phase === 'countdown');

/** Occupancy of unfinished pieces only (local hint; finished do not block). */
function buildOccupancy(exclude?: Cell): Set<string> {
  const set = new Set<string>();
  const excludeKey = exclude ? cellKey(exclude.row, exclude.col) : null;
  for (const piece of game.unfinishedBoardPieces) {
    const key = cellKey(piece.row, piece.col);
    if (excludeKey !== null && key === excludeKey) {
      continue;
    }
    set.add(key);
  }
  return set;
}

/** Legal one-step destinations for the selected own unfinished free piece (D5 / SC-MOVE-12/46). */
const legalTargets = computed((): Cell[] => {
  if (!isInteractive.value || !selectedPieceId.value || !mySeat.value || returningPieceId.value) {
    return [];
  }
  const piece = mySeat.value.pieces.find(
    (p) => p.pieceId === selectedPieceId.value && !isFinishedPiece(p) && !p.trapped,
  );
  if (!piece) {
    return [];
  }
  const from: Cell = { row: piece.row, col: piece.col };
  const occupied = buildOccupancy(from);
  const targets: Cell[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) {
        continue;
      }
      const row = from.row + dr;
      const col = from.col + dc;
      // Removed-task holes are landable (SC-BOARD-11/15); layout never-playable stays out.
      if (!isLandableCell(row, col)) {
        continue;
      }
      if (occupied.has(cellKey(row, col))) {
        continue;
      }
      targets.push({ row, col });
    }
  }
  return targets;
});

const legalTargetKeys = computed(
  () => new Set(legalTargets.value.map((c) => cellKey(c.row, c.col))),
);

/**
 * Driver spotlight for moves step 1: clamped 3×3 (±1 tile) around the selected
 * tourist — legal-move region, not the whole `.tourist-board` (SC-GAMEON-03).
 */
const legalMovesOnboardingStyle = computed((): Record<string, string> | null => {
  const keepForTour = gameOnboarding.activeBundleId === 'moves';
  if (legalTargets.value.length === 0 && !keepForTour) {
    return null;
  }
  if (!selectedPieceId.value || !mySeat.value) {
    return null;
  }
  const piece = mySeat.value.pieces.find((p) => p.pieceId === selectedPieceId.value);
  if (!piece) {
    return null;
  }
  const r0 = Math.max(0, piece.row - 1);
  const c0 = Math.max(0, piece.col - 1);
  const r1 = Math.min(9, piece.row + 1);
  const c1 = Math.min(9, piece.col + 1);
  return {
    '--prow': String(r0),
    '--pcol': String(c0),
    '--hl-rows': String(r1 - r0 + 1),
    '--hl-cols': String(c1 - c0 + 1),
  };
});

watch(
  () => game.openPeek,
  (peek) => {
    if (!peek || !isPeekOwner.value) {
      return;
    }
    lastOwnPeekPieceId.value = String(peek.pieceId);
    lastOwnPeekRow.value = Number(peek.row);
    lastOwnPeekCol.value = Number(peek.col);
    const reward = Number(peek.reward);
    lastOwnPeekReward.value =
      Number.isFinite(reward) && reward > 0 ? Math.floor(reward) : 0;
  },
);

function isCorrectKnowledgeOnboardingPiece(piece: BoardPiece): boolean {
  const anchor = correctKnowledgeOnboarding.value;
  return Boolean(
    anchor && piece.sessionId === anchor.sessionId && piece.pieceId === anchor.pieceId,
  );
}

/**
 * Correct-tour knowledge step: board TL badge over the scoring tourist
 * (stable even before schema knowledge sync — SC-GAMEON-06).
 */
const correctKnowledgeOnboarding = computed(
  (): {
    sessionId: string;
    pieceId: string;
    n: number;
    style: Record<string, string>;
  } | null => {
    if (driveBundleId.value !== 'correct' && gameOnboarding.activeBundleId !== 'correct') {
      return null;
    }
    const seat = mySeat.value;
    if (!seat) {
      return null;
    }
    // boardPieces is already unfinished (+ finishing clip); BoardPiece has no `finished`.
    const own = boardPieces.value.filter(
      (p) => p.sessionId === seat.sessionId && !p.disappearing,
    );
    if (own.length === 0) {
      return null;
    }
    const preferredId = lastOwnPeekPieceId.value;
    const piece =
      (preferredId ? own.find((p) => p.pieceId === preferredId) : undefined) ??
      own.find((p) => (p.knowledge ?? 0) > 0) ??
      own[0]!;
    const fromSchema = piece.knowledge ?? 0;
    const fromStore = game.knowledgePieces[piece.pieceId] ?? 0;
    const n = Math.max(fromSchema, fromStore, lastOwnPeekReward.value, 1);
    return {
      sessionId: piece.sessionId,
      pieceId: piece.pieceId,
      n,
      style: {
        '--prow': String(piece.row),
        '--pcol': String(piece.col),
      },
    };
  },
);

/** Legal center-ring cells for return-from-finish (SC-MOVE-57/58 / SC-FINISH-13). */
const legalReturnTargets = computed((): Cell[] => {
  if (!isInteractive.value || !returningPieceId.value || !mySeat.value) {
    return [];
  }
  if (mySeat.value.finishPlace !== 0) {
    return [];
  }
  const occupied = buildOccupancy();
  return CENTER_RING_CELLS.value.filter(
    (c) => isLandableCell(c.row, c.col) && !occupied.has(cellKey(c.row, c.col)),
  );
});

const legalReturnTargetKeys = computed(
  () => new Set(legalReturnTargets.value.map((c) => cellKey(c.row, c.col))),
);

const selectedCell = computed((): Cell | null => {
  if (!selectedPieceId.value || !mySeat.value) {
    return null;
  }
  const piece = mySeat.value.pieces.find(
    (p) => p.pieceId === selectedPieceId.value && !isFinishedPiece(p) && !p.trapped,
  );
  return piece ? { row: piece.row, col: piece.col } : null;
});

/** Dense filled strip ids only (SC-BOARD-89/90). */
const peekSlotPlacements = computed((): string[] => game.openPeek?.placements ?? []);

const peekSlotsEl = ref<HTMLElement | null>(null);

/**
 * Pool cards in session `poolOrder` only — no pack-order fallback while order is empty (D4 / SC-BOARD-92).
 */
const peekAnswerPoolCards = computed(() => {
  const order = game.openPeek?.poolOrder ?? [];
  if (order.length === 0) {
    return [];
  }
  const byId = new Map(game.answerCards.map((c) => [c.id, c]));
  const out: typeof game.answerCards = [];
  for (const id of order) {
    const card = byId.get(id);
    if (card) {
      out.push(card);
    }
  }
  return out;
});

/** Bound difficulty 1|2|3 for dots + badge tint (SC-BOARD-50). */
const peekDifficultyLevel = computed((): 1 | 2 | 3 => {
  const n = game.openPeek?.difficulty;
  return n === 1 || n === 2 || n === 3 ? n : 1;
});

/** Word-only badge `лёгкая|средняя|сложная` — no «Сложность:» prefix (SC-BOARD-50). */
const peekDifficultyBadgeLabel = computed(() => {
  const level = peekDifficultyLevel.value;
  return t(`content.difficultyWord.${level}`);
});

/** Submit enabled at ≥1 filled strip entry (SC-BOARD-53). */
const canSubmitPeek = computed(() => {
  if (!isPeekOwner.value || !game.openPeek) {
    return false;
  }
  return game.openPeek.placements.length >= 1;
});

function answerCardById(answerCardId: string) {
  return game.answerCards.find((c) => c.id === answerCardId);
}

function answerCardPrimary(answerCardId: string): string {
  const card = answerCardById(answerCardId);
  return card?.content || answerCardId;
}

function answerCardDescription(answerCardId: string): string {
  return answerCardById(answerCardId)?.description ?? '';
}

function onPeekAnswerClick(answerCardId: string) {
  if (!isPeekOwner.value) {
    return;
  }
  // Append — no slotIndex (D2/D4).
  game.sendPeekPlace({ answerCardId });
}

function onPeekSlotClick(slotIndex: number) {
  if (!isPeekOwner.value) {
    return;
  }
  const current = peekSlotPlacements.value[slotIndex];
  if (!current) {
    return;
  }
  game.sendPeekPlace({ slotIndex, answerCardId: '' });
}

function submitPeek() {
  if (!canSubmitPeek.value) {
    return;
  }
  game.sendPeekSubmit();
}

/** After peeker append, scroll newest strip entry into view (SC-BOARD-91). */
watch(
  () => game.openPeek?.placements.length ?? 0,
  async (len, prev) => {
    if (!isPeekOwner.value || len <= (prev ?? 0)) {
      return;
    }
    await nextTick();
    const root = peekSlotsEl.value;
    const last = root?.querySelector('.peek-slot:last-child') as HTMLElement | null;
    if (!root || !last) {
      return;
    }
    if (typeof last.scrollIntoView === 'function') {
      last.scrollIntoView({ behavior: 'smooth', inline: 'end', block: 'nearest' });
    } else {
      // jsdom / older hosts — keep newest entry reachable via horizontal scroll.
      root.scrollLeft = Math.max(0, last.offsetLeft + last.offsetWidth - root.clientWidth);
    }
  },
);

/** Board-level grille counters (above grille overlay sibling — SC-BOARD-85). */
interface BoardGrilleBadge {
  key: string;
  row: number;
  col: number;
  remainingTurns: number;
}

const boardGrilleBadges = computed((): BoardGrilleBadge[] => {
  const out: BoardGrilleBadge[] = [];
  for (const piece of boardPieces.value) {
    if (piece.disappearing || !piece.trapped) {
      continue;
    }
    const n = piece.remainingTurns ?? 0;
    if (n <= 0) {
      continue;
    }
    out.push({
      key: pieceKey(piece.sessionId, piece.pieceId),
      row: piece.row,
      col: piece.col,
      remainingTurns: n,
    });
  }
  return out;
});

function boardGrilleBadgeStyle(badge: BoardGrilleBadge): Record<string, string> {
  const piece = boardPieces.value.find((p) => pieceKey(p.sessionId, p.pieceId) === badge.key);
  if (piece) {
    return pieceStyle(piece);
  }
  return {
    '--prow': String(badge.row),
    '--pcol': String(badge.col),
  };
}

function stripGrilleRemaining(pieceId: string): number {
  const piece = mySeat.value?.pieces.find((p) => p.pieceId === pieceId);
  if (!piece || !piece.trapped) {
    return 0;
  }
  const n = piece.remainingTurns ?? 0;
  return n > 0 ? n : 0;
}

/** Own strip TR carried — schema piece.knowledge authoritative (D7 / SC-PRESENCE-52). */
function stripPieceKnowledge(pieceId: string): number {
  if (isStripSlotFinished(pieceId)) {
    return 0;
  }
  const fromSeat = mySeat.value?.pieces.find((p) => p.pieceId === pieceId)?.knowledge;
  if (typeof fromSeat === 'number' && fromSeat > 0) {
    return fromSeat;
  }
  // Optional private write-through before next schema mirror.
  const n = game.knowledgePieces[pieceId];
  return typeof n === 'number' && n > 0 ? n : 0;
}

function hasAdjacentFreeRescuer(trapped: GamePiece): boolean {
  if (!mySeat.value || !trapped.trapped || trapped.finished) {
    return false;
  }
  const target: Cell = { row: trapped.row, col: trapped.col };
  for (const piece of mySeat.value.pieces) {
    if (piece.pieceId === trapped.pieceId || piece.finished || piece.trapped) {
      continue;
    }
    if (chebyshevDistance({ row: piece.row, col: piece.col }, target) === 1) {
      return true;
    }
  }
  return false;
}

function findAdjacentFreeRescuer(trapped: GamePiece): GamePiece | null {
  if (!mySeat.value || !trapped.trapped || trapped.finished) {
    return null;
  }
  const target: Cell = { row: trapped.row, col: trapped.col };
  for (const piece of mySeat.value.pieces) {
    if (piece.pieceId === trapped.pieceId || piece.finished || piece.trapped) {
      continue;
    }
    if (chebyshevDistance({ row: piece.row, col: piece.col }, target) === 1) {
      return piece;
    }
  }
  return null;
}

/** Rescue affordances over own trapped pieces with adj free (SC-MOVE-113 UX). */
const rescueAffordances = computed((): RescueAffordance[] => {
  if (!isInteractive.value || !mySeat.value || returningPieceId.value) {
    return [];
  }
  const out: RescueAffordance[] = [];
  for (const piece of mySeat.value.pieces) {
    if (!piece.trapped || piece.finished) {
      continue;
    }
    if (!hasAdjacentFreeRescuer(piece)) {
      continue;
    }
    out.push({ pieceId: piece.pieceId, row: piece.row, col: piece.col });
  }
  return out;
});

function rescueAffordanceStyle(rescue: RescueAffordance): Record<string, string> {
  return {
    '--prow': String(rescue.row),
    '--pcol': String(rescue.col),
  };
}

function listLegalReturnCellsHint(): Cell[] {
  if (!mySeat.value || mySeat.value.finishPlace !== 0) {
    return [];
  }
  const occupied = buildOccupancy();
  return CENTER_RING_CELLS.value.filter(
    (c) => isLandableCell(c.row, c.col) && !occupied.has(cellKey(c.row, c.col)),
  );
}

function canReturn(pieceId: string): boolean {
  if (!isInteractive.value || !mySeat.value) {
    return false;
  }
  if (mySeat.value.finishPlace !== 0 || !isStripSlotFinished(pieceId)) {
    return false;
  }
  return listLegalReturnCellsHint().length > 0;
}

/** Finish-tour: show return chrome on a finished strip slot even if not yet actionable. */
function isFinishTourActive(): boolean {
  return driveBundleId.value === 'finish' || gameOnboarding.activeBundleId === 'finish';
}

function showFinishReturnOnboarding(pieceId: string): boolean {
  return isFinishTourActive() && isStripSlotFinished(pieceId);
}

/** Single Driver target — prefer actionable return, else first finished strip slot. */
function isFinishReturnOnboardingTarget(pieceId: string): boolean {
  if (!isFinishTourActive() && !canReturn(pieceId)) {
    return false;
  }
  if (canReturn(pieceId)) {
    const firstActionable = stripPieceIds.value.find((id) => canReturn(id));
    return firstActionable === pieceId;
  }
  if (!showFinishReturnOnboarding(pieceId)) {
    return false;
  }
  const firstFinished = stripPieceIds.value.find((id) => isStripSlotFinished(id));
  return firstFinished === pieceId;
}

/** Legal one-step destinations for a specific free unfinished piece (hint only). */
function legalMoveCellsForPiece(piece: GamePiece): Cell[] {
  if (piece.finished || piece.trapped) {
    return [];
  }
  const from: Cell = { row: piece.row, col: piece.col };
  const occupied = buildOccupancy(from);
  const targets: Cell[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) {
        continue;
      }
      const row = from.row + dr;
      const col = from.col + dc;
      if (!isLandableCell(row, col)) {
        continue;
      }
      if (occupied.has(cellKey(row, col))) {
        continue;
      }
      targets.push({ row, col });
    }
  }
  return targets;
}

function pieceCanRescue(piece: GamePiece): boolean {
  if (piece.finished || piece.trapped || !mySeat.value) {
    return false;
  }
  for (const other of mySeat.value.pieces) {
    if (!other.trapped || other.finished || other.pieceId === piece.pieceId) {
      continue;
    }
    if (
      chebyshevDistance({ row: piece.row, col: piece.col }, { row: other.row, col: other.col }) ===
      1
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Own unfinished free piece that can move / rescue, or finished that can return
 * (SC-PRESENCE-30/31/32; peek/push retired — SC-BOARD-84 / SC-MOVE-114).
 */
function isActionableOwnPiece(piece: GamePiece, index: number): ActionableCandidate | null {
  if (piece.finished) {
    if (canReturn(piece.pieceId)) {
      return { pieceId: piece.pieceId, row: piece.row, col: piece.col, index };
    }
    return null;
  }
  if (piece.trapped) {
    return null;
  }
  if (legalMoveCellsForPiece(piece).length > 0 || pieceCanRescue(piece)) {
    return { pieceId: piece.pieceId, row: piece.row, col: piece.col, index };
  }
  return null;
}

const actionableCandidates = computed((): ActionableCandidate[] => {
  if (!isInteractive.value || !mySeat.value) {
    return [];
  }
  const out: ActionableCandidate[] = [];
  mySeat.value.pieces.forEach((piece, index) => {
    const candidate = isActionableOwnPiece(piece, index);
    if (candidate) {
      out.push(candidate);
    }
  });
  return out;
});

/** Focus at 3 o’clock when ≥1 actionable (SC-PRESENCE-53/30/32/37). */
const canShowFocusControl = computed(
  () => isInteractive.value && actionableCandidates.value.length > 0,
);

function focusOriginCell(): { row: number; col: number } {
  if (selectedPieceId.value && mySeat.value) {
    const sel = mySeat.value.pieces.find((p) => p.pieceId === selectedPieceId.value);
    if (sel && !sel.finished) {
      return { row: sel.row, col: sel.col };
    }
  }
  return BOARD_CENTER;
}

function onFocusActionableClick() {
  if (!canShowFocusControl.value || !mySeat.value) {
    return;
  }
  const pieceId = pickNearestActionablePieceId(actionableCandidates.value, focusOriginCell());
  if (!pieceId) {
    return;
  }
  const piece = mySeat.value.pieces.find((p) => p.pieceId === pieceId);
  if (!piece) {
    return;
  }
  if (piece.finished) {
    onReturnAffordanceClick(pieceId);
    return;
  }
  selectOwnPiece(pieceId);
}

function grilleStyle(grille: GrilleOverlay): Record<string, string> {
  return {
    '--prow': String(grille.row),
    '--pcol': String(grille.col),
    '--grille-anim-ms': `${GRILLE_ANIM_MS}ms`,
  };
}

function catapultStyle(catapult: CatapultOverlay): Record<string, string> {
  return {
    '--prow': String(catapult.row),
    '--pcol': String(catapult.col),
    '--catapult-anim-ms': `${CATAPULT_ANIM_MS}ms`,
    '--catapult-broken-vanish-ms': `${CATAPULT_BROKEN_VANISH_MS}ms`,
  };
}

function chromeGrillePhase(pieceId: string): GrillePhase | undefined {
  return chromeGrilleByPieceId.value[pieceId];
}

function isTileSelected(tile: BoardTile): boolean {
  const sel = selectedCell.value;
  if (!sel || !isInteractive.value || returningPieceId.value) {
    return false;
  }
  // Per-cell finish chrome — no block-wide center outline (SC-MOVE-65).
  return tile.row === sel.row && tile.col === sel.col;
}

function isTileTarget(tile: BoardTile): boolean {
  if (!isInteractive.value) {
    return false;
  }
  // Return-mode: same red outline as ordinary move targets (SC-FINISH-13 / SC-MOVE-12).
  if (returningPieceId.value) {
    if (legalReturnTargetKeys.value.size === 0) {
      return false;
    }
    if (tile.kind === 'center') {
      return false;
    }
    return legalReturnTargetKeys.value.has(cellKey(tile.row, tile.col));
  }
  if (legalTargetKeys.value.size === 0) {
    return false;
  }
  // Selection chrome wins over target on the selected piece’s own cell (SC-MOVE-65).
  if (
    selectedCell.value &&
    tile.row === selectedCell.value.row &&
    tile.col === selectedCell.value.col
  ) {
    return false;
  }
  return legalTargetKeys.value.has(cellKey(tile.row, tile.col));
}

function isOwnPiece(piece: BoardPiece): boolean {
  return Boolean(mySeat.value && piece.sessionId === mySeat.value.sessionId);
}

function suppressPieceTransition(piece: BoardPiece): boolean {
  return suppressPieceTransitionKeys.value.has(pieceKey(piece.sessionId, piece.pieceId));
}

function pieceStyle(piece: BoardPiece): Record<string, string> {
  const key = pieceKey(piece.sessionId, piece.pieceId);
  const clip = travelClipByKey.value.get(key);
  if (clip) {
    const cell = travelClipPaintCell(clip);
    return {
      '--prow': String(cell.row),
      '--pcol': String(cell.col),
    };
  }
  const catapultPin = catapultPinByPieceKey.value.get(key);
  if (catapultPin) {
    return {
      '--prow': String(catapultPin.row),
      '--pcol': String(catapultPin.col),
    };
  }
  const catapultVisual = catapultVisualByKey.value.get(key);
  if (catapultVisual) {
    return {
      '--prow': String(catapultVisual.row),
      '--pcol': String(catapultVisual.col),
    };
  }
  const override = rescueAnimOverride.value;
  if (override && override.sessionId === piece.sessionId && override.pieceId === piece.pieceId) {
    return {
      '--prow': String(override.row),
      '--pcol': String(override.col),
    };
  }
  return {
    '--prow': String(piece.row),
    '--pcol': String(piece.col),
  };
}

function selectOwnPiece(pieceId: string) {
  if (!isInteractive.value || !mySeat.value) {
    return;
  }
  const piece = mySeat.value.pieces.find((p) => p.pieceId === pieceId);
  // Finished / trapped: no move or peek selection (SC-MOVE-52/53 UX).
  if (!piece || isFinishedPiece(piece) || piece.trapped) {
    return;
  }
  returningPieceId.value = null;
  selectedPieceId.value = pieceId;
}

/** Lock board chrome for travel (default) or approach+back (rescue = 2×). */
function beginMoveAnimation(durationMs: number = MOVE_ANIM_MS) {
  moveAnimating.value = true;
  clearPipelineSettleTimer();
  if (moveAnimTimer !== undefined) {
    clearTimeout(moveAnimTimer);
  }
  moveAnimTimer = setTimeout(() => {
    moveAnimating.value = false;
    moveAnimTimer = undefined;
    scheduleBoardPipelineSettle();
  }, durationMs + 50);
}

function submitMove(pieceId: string, row: number, col: number) {
  if (!isInteractive.value) {
    return;
  }
  beginBoardPipelineLock();
  // D2: own click→center — start finish clip with from = local cell, to = center target.
  let startedFinishClip = false;
  if (isCenterCell(row, col) && mySeat.value) {
    const piece = mySeat.value.pieces.find((p) => p.pieceId === pieceId && !isFinishedPiece(p));
    if (piece && !isCenterCell(piece.row, piece.col)) {
      const key = pieceKey(mySeat.value.sessionId, pieceId);
      const from: Cell = { row: piece.row, col: piece.col };
      const nextKnown = new Map(lastKnownBoardCellByKey.value);
      nextKnown.set(key, from);
      lastKnownBoardCellByKey.value = nextKnown;
      startedFinishClip = startTravelClip(key, 'finish', from, { row, col });
    }
  }
  // Animate / lock input only when the store actually sent (room + isMyTurn).
  if (!game.sendMove(pieceId, row, col)) {
    if (mySeat.value && startedFinishClip) {
      clearTravelClip(pieceKey(mySeat.value.sessionId, pieceId));
    }
    releaseBoardPipelineLock();
    return;
  }
  // Optimistic board-action spent (D3 / SC-MOVE-110).
  const pre = mySeat.value?.pieces.find((p) => p.pieceId === pieceId);
  boardActionSpent.value = true;
  boardActionPreCell.value = pre ? { pieceId, row: pre.row, col: pre.col } : { pieceId, row, col };
  // Keep-focus after non-finishing move (SC-MOVE-46); clear only on center finish.
  // Center finish: lock busy for FINISH_TRAVEL_MS (+ fade covered by travel clip busy).
  if (isCenterCell(row, col)) {
    selectedPieceId.value = null;
    beginMoveAnimation(FINISH_TRAVEL_MS);
    return;
  }
  beginMoveAnimation();
}

function onPieceClick(piece: BoardPiece) {
  if (!isInteractive.value || !isOwnPiece(piece) || piece.disappearing) {
    return;
  }
  selectOwnPiece(piece.pieceId);
}

/** Strip slot: select unfinished non-trapped; finished body alone does not start return (SC-FINISH-16). */
function onStripSlotClick(pieceId: string) {
  if (!isInteractive.value) {
    return;
  }
  if (isStripSlotFinished(pieceId) || isStripSlotTrapped(pieceId)) {
    return;
  }
  selectOwnPiece(pieceId);
}

/** Return affordance → enter return-mode without confirm (SC-FINISH-13 / SC-MOVE-57). */
function onReturnAffordanceClick(pieceId: string) {
  if (!canReturn(pieceId)) {
    return;
  }
  selectedPieceId.value = null;
  returningPieceId.value = pieceId;
}

function submitReturn(pieceId: string, row: number, col: number) {
  if (!isInteractive.value || !returningPieceId.value) {
    return;
  }
  beginBoardPipelineLock();
  const to: Cell = { row, col };
  const from = nearestCenterCell(to);
  const key = mySeat.value ? pieceKey(mySeat.value.sessionId, pieceId) : null;
  // D2: own return — start clip before sync so ring does not snap without travel.
  if (key) {
    startTravelClip(key, 'return', from, to);
  }
  if (!game.sendReturnFromFinish(pieceId, row, col)) {
    if (key) {
      clearTravelClip(key);
    }
    releaseBoardPipelineLock();
    return;
  }
  boardActionSpent.value = true;
  // Pre = finished center (origin), not ring target — silent-reject recover.
  const finished = mySeat.value?.pieces.find((p) => p.pieceId === pieceId && p.finished);
  boardActionPreCell.value = finished
    ? { pieceId, row: finished.row, col: finished.col }
    : { pieceId, row: from.row, col: from.col };
  returningPieceId.value = null;
  beginMoveAnimation();
}

function onRescueClick(pieceId: string) {
  if (!isInteractive.value || !mySeat.value) {
    return;
  }
  const trapped = mySeat.value.pieces.find(
    (p) => p.pieceId === pieceId && p.trapped && !p.finished,
  );
  if (!trapped) {
    return;
  }
  const rescuer = findAdjacentFreeRescuer(trapped);
  if (!rescuer) {
    return;
  }
  beginBoardPipelineLock();
  if (!game.sendRescue(pieceId)) {
    releaseBoardPipelineLock();
    return;
  }
  returningPieceId.value = null;
  // Brief approach-and-back (D5); server does not move the rescuer.
  beginMoveAnimation(MOVE_ANIM_MS * 2);
  const seatId = mySeat.value.sessionId;
  rescueAnimOverride.value = {
    sessionId: seatId,
    pieceId: rescuer.pieceId,
    row: trapped.row,
    col: trapped.col,
  };
  window.setTimeout(() => {
    rescueAnimOverride.value = {
      sessionId: seatId,
      pieceId: rescuer.pieceId,
      row: rescuer.row,
      col: rescuer.col,
    };
    window.setTimeout(() => {
      rescueAnimOverride.value = null;
    }, MOVE_ANIM_MS);
  }, MOVE_ANIM_MS);
}

function onTileClick(tile: BoardTile) {
  if (!isInteractive.value) {
    return;
  }

  if (returningPieceId.value) {
    if (tile.kind === 'center') {
      return;
    }
    if (legalReturnTargetKeys.value.has(cellKey(tile.row, tile.col))) {
      submitReturn(returningPieceId.value, tile.row, tile.col);
    }
    return;
  }

  if (!selectedPieceId.value) {
    return;
  }

  // Finish cells: submit the activated cell only — no nearest-legal remap (SC-MOVE-65).
  if (legalTargetKeys.value.has(cellKey(tile.row, tile.col))) {
    submitMove(selectedPieceId.value, tile.row, tile.col);
  }
}

function onPieceTransitionEnd(event: TransitionEvent) {
  if (event.propertyName !== 'left' && event.propertyName !== 'top') {
    return;
  }
  // Clear animating early when travel finishes (timer is backup).
  if (moveAnimating.value) {
    moveAnimating.value = false;
    if (moveAnimTimer !== undefined) {
      clearTimeout(moveAnimTimer);
      moveAnimTimer = undefined;
    }
    scheduleBoardPipelineSettle();
  }
}

/**
 * Occupied seats only (store mirrors MapSchema — no empty slots).
 * Join order = array order from sync map forEach (design D9).
 * Seated: opponents above board; bottom HUD = own + strip.
 * Spectator: all markers above board; no bottom presence HUD.
 */
const isSeatedViewer = computed((): boolean => {
  const selfId = game.sessionId;
  return Boolean(selfId && game.seats.some((s) => s.sessionId === selfId));
});

/** Markers above the board — opponents (seated) or all occupied (spectator). */
const topPresenceMarkers = computed((): PresenceMarker[] => {
  const seats = game.seats;
  const selfId = game.sessionId;
  const self = seats.find((s) => s.sessionId === selfId);
  if (self) {
    return seats.filter((s) => s.sessionId !== selfId).map(toMarker);
  }
  return seats.map(toMarker);
});

/** Sticky bottom HUD: own marker + strip only when seated (SC-PRESENCE-02/22). */
const bottomHudItems = computed((): HudItem[] => {
  const seats = game.seats;
  const selfId = game.sessionId;
  const self = seats.find((s) => s.sessionId === selfId);
  if (!self) {
    return [];
  }
  const items: HudItem[] = [
    { kind: 'marker', key: `presence-${self.sessionId}`, marker: toMarker(self) },
  ];
  if (hasOwnPieces.value) {
    items.push({ kind: 'strip', key: 'strip' });
  }
  return items;
});

function toMarker(seat: GameSeat): PresenceMarker {
  return {
    sessionId: seat.sessionId,
    touristId: seat.touristId,
    connected: seat.connected,
    reconnectUntil: seat.reconnectUntil,
    isCurrentTurn:
      Boolean(game.currentTurnSessionId) && seat.sessionId === game.currentTurnSessionId,
    finishPlace: seat.finishPlace,
    isBot: seat.isBot,
    deliveredKnowledge: seat.deliveredKnowledge ?? 0,
  };
}

function showGraceRing(marker: PresenceMarker): boolean {
  return !marker.connected && marker.reconnectUntil > 0;
}

/**
 * Active turn countdown on current-turn seat while deadline is synced (SC-PRESENCE-54/10).
 * Outer progress keeps reserved chrome when inactive (SC-PRESENCE-11).
 * While training pause parks `turnUntil=0`, keep a frozen outer ring (design D3 / SC-GAMEON-03).
 */
function showTurnRing(marker: PresenceMarker): boolean {
  if (!marker.isCurrentTurn || game.phase !== 'playing') {
    return false;
  }
  if (game.turnUntil > 0 && game.turnBudgetSeconds > 0) {
    return true;
  }
  return (
    game.trainingPauseActive && frozenTurnRingSeconds.value != null && game.turnBudgetSeconds > 0
  );
}

/** Outer ring max = synced budget (60); fallback keeps layout stable. */
const turnRingMax = computed(() => (game.turnBudgetSeconds > 0 ? game.turnBudgetSeconds : 60));

function turnRingValue(marker: PresenceMarker): number {
  if (!showTurnRing(marker)) {
    return 0;
  }
  if (game.turnUntil > 0) {
    return turnRemainingSeconds(game.turnUntil, game.turnBudgetSeconds, nowMs.value);
  }
  return frozenTurnRingSeconds.value ?? 0;
}

/** Blue multi; red leftover single-eligible (SC-PRESENCE-08/09). */
function turnRingColor(marker: PresenceMarker): string {
  if (!showTurnRing(marker)) {
    return 'transparent';
  }
  return game.isSoloBudget ? 'negative' : 'primary';
}

/** Own unfinished piece occupies this cell (onboarding highlight anchors). */
function isOwnPieceCell(row: number, col: number): boolean {
  const seat = mySeat.value;
  if (!seat) {
    return false;
  }
  return seat.pieces.some((p) => !p.finished && p.row === row && p.col === col);
}

/** Own trapped piece cell — jail bundle highlight. */
function isJailHighlightCell(row: number, col: number): boolean {
  const seat = mySeat.value;
  if (!seat) {
    return false;
  }
  return seat.pieces.some((p) => p.trapped && !p.finished && p.row === row && p.col === col);
}

/** Catapult training hold / revealing cell for own piece. */
function isCatapultHighlightCell(row: number, col: number): boolean {
  const key = cellKey(row, col);
  if (catapultTrainingHoldKey.value === key) {
    return true;
  }
  if (!game.revealingCatapultKeys.includes(key)) {
    return false;
  }
  return isOwnPieceCell(row, col) || ownPieceWasOnCatapultCell(row, col);
}

function ownPieceWasOnCatapultCell(row: number, col: number): boolean {
  // During hold the piece stays pinned on the catapult cell.
  return Boolean(
    catapultTrainingHoldKey.value && catapultTrainingHoldKey.value === cellKey(row, col),
  );
}

/** Last own peek land cell — correct emptied / wrong flipped target (SC-GAMEON-06/07). */
function isLastOwnPeekCell(row: number, col: number): boolean {
  return (
    lastOwnPeekRow.value != null &&
    lastOwnPeekCol.value != null &&
    row === lastOwnPeekRow.value &&
    col === lastOwnPeekCol.value
  );
}

function isCorrectTourActive(): boolean {
  return driveBundleId.value === 'correct' || gameOnboarding.activeBundleId === 'correct';
}

function isWrongTourActive(): boolean {
  return driveBundleId.value === 'wrong' || gameOnboarding.activeBundleId === 'wrong';
}

/**
 * Board cell Driver anchors (SC-GAMEON-02/06/07/08/10).
 * Jail/catapult outrank generic own-cell so trapped/catapult targets stay findable.
 * Correct emptyCell / wrong cell use last peek land — not first `own-cell` in DOM.
 */
function tileOnboardingTestId(tile: {
  kind: string;
  row: number;
  col: number;
  removed?: boolean;
}): string | undefined {
  if (tile.kind === 'center') {
    return 'game-onboarding-finish-cell';
  }
  if (isJailHighlightCell(tile.row, tile.col)) {
    return 'game-onboarding-jail-cell';
  }
  if (isCatapultHighlightCell(tile.row, tile.col)) {
    return 'game-onboarding-catapult-cell';
  }
  if (isCorrectTourActive() && isLastOwnPeekCell(tile.row, tile.col)) {
    return 'game-onboarding-correct-empty-cell';
  }
  if (isWrongTourActive() && isLastOwnPeekCell(tile.row, tile.col)) {
    return 'game-onboarding-wrong-cell';
  }
  if (isOwnPieceCell(tile.row, tile.col)) {
    return 'game-onboarding-own-cell';
  }
  return undefined;
}

/** Affordance only on own online seated marker (SC-SAY-07/08). */
function canSendSay(marker: PresenceMarker): boolean {
  return Boolean(game.sessionId) && marker.sessionId === game.sessionId && marker.connected;
}

/** Ready control beside own say when eligible (SC-START-09). */
function canShowReady(marker: PresenceMarker): boolean {
  return canSendReady.value && marker.sessionId === game.sessionId;
}

/** Live bubbles for a seat — TTL from server `at`, max 3, oldest→newest (D4). */
function liveSaysFor(sessionId: string): SayEvent[] {
  const now = nowMs.value;
  return game.sayEvents
    .filter((e) => e.sessionId === sessionId && now - e.at < SAY_TTL_MS)
    .sort((a, b) => a.at - b.at)
    .slice(-3);
}

function toggleSayPicker() {
  sayPickerOpen.value = !sayPickerOpen.value;
}

function chooseSayPreset(presetId: SayPresetId) {
  sayPickerOpen.value = false;
  game.sendSay(presetId);
}

function onReadyClick() {
  sayPickerOpen.value = false;
  game.sendReady();
}

function closeSayPicker() {
  sayPickerOpen.value = false;
}

/** Remaining grace seconds (full at disconnect → empty at deadline). */
function graceRemaining(reconnectUntil: number): number {
  if (reconnectUntil <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(GRACE_SECONDS, (reconnectUntil - nowMs.value) / 1000));
}

async function ensureTouristRoom() {
  if (game.consentedLeaving || rejoinInFlight || game.room) {
    return;
  }

  const raw = route.params.roomId;
  const roomId = typeof raw === 'string' && raw.length > 0 ? raw : undefined;
  if (!roomId) {
    await router.replace({ name: 'lobby' });
    return;
  }

  rejoinInFlight = true;
  try {
    await game.rejoinGame(roomId);
  } catch {
    if (!game.consentedLeaving) {
      await router.replace({ name: 'lobby' });
    }
  } finally {
    rejoinInFlight = false;
  }
}

// Clear local selection when turn ends / not playing / spectator (SC-MOVE-11…13 / SC-BOARD-05).
watch([isMyTurn, isPlaying], ([mine, playing]) => {
  if (!mine || !playing) {
    selectedPieceId.value = null;
    returningPieceId.value = null;
    releaseBoardPipelineLock();
  }
});

/**
 * When trap/finish visuals take over, pause settle; when they end, settle so
 * intent lock releases into grille hold briefly then unlocks for rescue (D4).
 */
watch(
  () => hasVisualBoardPresentation(),
  (active) => {
    if (active) {
      clearPipelineSettleTimer();
    } else if (boardPipelineLock.value && !moveAnimating.value) {
      scheduleBoardPipelineSettle();
    }
  },
);

// Lock move/peek selection if the selected piece becomes trapped (SC-MOVE-52/53 UX).
watch(
  () => {
    if (!selectedPieceId.value || !mySeat.value) {
      return false;
    }
    return Boolean(mySeat.value.pieces.find((p) => p.pieceId === selectedPieceId.value)?.trapped);
  },
  (trapped) => {
    if (trapped) {
      selectedPieceId.value = null;
    }
  },
);

// Clear local board-action spent when turn leaves this seat (D3 / SC-MOVE-110).
watch(isMyTurn, (mine) => {
  if (!mine) {
    clearBoardActionSpent();
  }
});

/**
 * Same-seat re-grant: become-current re-arms turnUntil even when
 * currentTurnSessionId never left us on the wire (instant all-jail skip-back).
 * Clear spent + return-mode so the new grant is interactive (D11 / SC-MOVE-128).
 * Do not clear on countdown ticks within the same armed deadline (SC-MOVE-110).
 */
watch(turnUntil, (next, prev) => {
  if (!isMyTurn.value) {
    return;
  }
  if (!(next > 0) || next === prev) {
    return;
  }
  clearBoardActionSpent();
});

/**
 * Sync revealed holding grilles → drop on appear, rise+vanish on clear (SC-BOARD-18/19).
 * Mid-join / remount shows hold without drop.
 * While catapult hop queue is presenting, defer new drops (SC-BOARD-29/30).
 */
watch(
  () => game.holdingGrilleKeys.slice(),
  (next, prev) => {
    const nextSet = new Set(next);
    const prevSet = new Set(prev ?? []);
    const isInitial = prev === undefined;

    for (const key of nextSet) {
      if (prevSet.has(key)) {
        continue;
      }
      const cell = parseCellKey(key);
      if (!cell) {
        continue;
      }
      // Defer grille drop until catapult hops finish (SC-BOARD-29/30).
      if (
        !isInitial &&
        (catapultPlaying || catapultQueue.length > 0 || catapultOverlays.value.length > 0)
      ) {
        const pending = new Set(pendingGrilleDropKeys.value);
        pending.add(key);
        pendingGrilleDropKeys.value = pending;
        continue;
      }
      startGrilleDropOverlay(key, cell, isInitial ? 'hold' : 'drop');
    }

    for (const key of prevSet) {
      if (nextSet.has(key)) {
        continue;
      }
      // Cleared before deferred drop — drop the pending entry.
      if (pendingGrilleDropKeys.value.has(key)) {
        const pending = new Set(pendingGrilleDropKeys.value);
        pending.delete(key);
        pendingGrilleDropKeys.value = pending;
      }
      grilleOverlays.value = grilleOverlays.value.map((g) =>
        g.key === key ? { ...g, phase: 'rise' } : g,
      );
      const existing = grilleTimers.get(key);
      if (existing !== undefined) {
        clearTimeout(existing);
      }
      grilleTimers.set(
        key,
        setTimeout(() => {
          grilleTimers.delete(key);
          grilleOverlays.value = grilleOverlays.value.filter((g) => g.key !== key);
        }, GRILLE_ANIM_MS),
      );
    }
  },
  { immediate: true },
);

function startGrilleDropOverlay(key: string, cell: Cell, phase: GrillePhase) {
  grilleOverlays.value = [
    ...grilleOverlays.value.filter((g) => g.key !== key),
    {
      key,
      row: cell.row,
      col: cell.col,
      phase,
    },
  ];
  const existing = grilleTimers.get(key);
  if (existing !== undefined) {
    clearTimeout(existing);
  }
  if (phase === 'drop') {
    grilleTimers.set(
      key,
      setTimeout(() => {
        grilleTimers.delete(key);
        grilleOverlays.value = grilleOverlays.value.map((g) =>
          g.key === key && g.phase === 'drop' ? { ...g, phase: 'hold' } : g,
        );
      }, GRILLE_ANIM_MS),
    );
  }
}

/** Flush deferred grille drops after catapult queue drains (SC-BOARD-29/30). */
function flushPendingGrilleDrops() {
  if (catapultPlaying || catapultQueue.length > 0 || catapultOverlays.value.length > 0) {
    return;
  }
  const pending = pendingGrilleDropKeys.value;
  if (pending.size === 0) {
    return;
  }
  const stillHolding = new Set(game.holdingGrilleKeys);
  pendingGrilleDropKeys.value = new Set();
  for (const key of pending) {
    if (!stillHolding.has(key)) {
      continue;
    }
    if (grilleOverlays.value.some((g) => g.key === key)) {
      continue;
    }
    const cell = parseCellKey(key);
    if (!cell) {
      continue;
    }
    startGrilleDropOverlay(key, cell, 'drop');
  }
}

/**
 * Sync revealing catapults → sequential queue: land → overlay → (travel) → next
 * (SC-BOARD-23…28 / D5/D11/D13). Local presentation owns timing; server may clear
 * keys early. Mid-join skips replay.
 * flush 'pre' (not 'sync'): seats+revealing from atomic mirror must not fire mid-tick
 * with pieces already at fling dest and empty revealing (D13).
 */
watch(
  () => ({
    revealing: game.revealingCatapultKeys.slice(),
    broken: game.brokenCatapultKeys.slice(),
    pieces: game.unfinishedBoardPieces.map((p) => ({
      key: pieceKey(p.sessionId, p.pieceId),
      row: p.row,
      col: p.col,
    })),
    finished: game.seats.flatMap((s) =>
      s.pieces.filter((p) => p.finished).map((p) => pieceKey(s.sessionId, p.pieceId)),
    ),
  }),
  (next, prev) => {
    if (prev === undefined) {
      for (const key of next.revealing) {
        catapultEnqueuedKeys.add(key);
      }
      return;
    }
    enqueueCatapultPresentations(next, prev);
  },
  { flush: 'pre', deep: true, immediate: true },
);

function catapultDelay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      catapultDelayTimers.delete(timer);
      resolve();
    }, ms);
    catapultDelayTimers.add(timer);
  });
}

function refreshCatapultPresentationBusy() {
  catapultPresentationBusy.value =
    catapultPlaying || catapultQueue.length > 0 || catapultOverlays.value.length > 0;
}

function parsePieceKey(key: string): { sessionId: string; pieceId: string } | null {
  const colon = key.indexOf(':');
  if (colon <= 0) {
    return null;
  }
  return { sessionId: key.slice(0, colon), pieceId: key.slice(colon + 1) };
}

function syncCellForPieceKey(key: string): Cell | null {
  const parsed = parsePieceKey(key);
  if (!parsed) {
    return null;
  }
  const seat = game.seats.find((s) => s.sessionId === parsed.sessionId);
  const piece = seat?.pieces.find((p) => p.pieceId === parsed.pieceId);
  if (!piece) {
    return null;
  }
  return { row: piece.row, col: piece.col };
}

/** True when synced seat piece is finished. */
function isPieceFinishedInSync(key: string): boolean {
  const parsed = parsePieceKey(key);
  if (!parsed) {
    return false;
  }
  const seat = game.seats.find((s) => s.sessionId === parsed.sessionId);
  const piece = seat?.pieces.find((p) => p.pieceId === parsed.pieceId);
  return Boolean(piece?.finished);
}

/** Catapult queue/pin owns this piece's presentation (SC-FINISH-20/37). */
function catapultOwnsPiece(key: string): boolean {
  if (catapultPinByPieceKey.value.has(key) || catapultVisualByKey.value.has(key)) {
    return true;
  }
  return catapultQueue.some((item) => item.pieceKey === key);
}

/**
 * After successful vanish: finish travel when piece finished / dest is center,
 * even if finish sync arrived after reveal enqueue (D17 / SC-FINISH-20 / SC-BOARD-31).
 */
function shouldFinishTravelAfterVanish(item: CatapultQueueItem): boolean {
  if (!item.pieceKey || item.broken) {
    return false;
  }
  if (item.finishes) {
    return true;
  }
  if (isPieceFinishedInSync(item.pieceKey)) {
    return true;
  }
  if (item.travelTo && isCenterCell(item.travelTo.row, item.travelTo.col)) {
    return true;
  }
  const sync = syncCellForPieceKey(item.pieceKey);
  return Boolean(sync && isCenterCell(sync.row, sync.col));
}

function patchTravelClip(key: string, clip: TravelClip) {
  const next = new Map(travelClipByKey.value);
  next.set(key, clip);
  travelClipByKey.value = next;
}

function clearTravelClipTimers(key: string) {
  const timer = travelClipTimers.get(key);
  if (timer !== undefined) {
    clearTimeout(timer);
    travelClipTimers.delete(key);
  }
}

/** Drop one travel clip (silent reject / send fail / travel done / return cancel). */
function clearTravelClip(key: string) {
  clearTravelClipTimers(key);
  if (!travelClipByKey.value.has(key)) {
    return;
  }
  const next = new Map(travelClipByKey.value);
  next.delete(key);
  travelClipByKey.value = next;
  removeSuppressTransition(key);
}

/**
 * Return clip must outlive late unfinished sync (SC-FINISH-15): clearing while
 * still finished drops the piece from boardPieces until sync, then re-starts travel.
 */
const RETURN_CLIP_SYNC_GRACE_MS = 2000;

function clearReturnClipWhenUnfinished(key: string, deadlineMs: number) {
  const clip = travelClipByKey.value.get(key);
  if (!clip || clip.kind !== 'return') {
    return;
  }
  if (isPieceFinishedInSync(key) && Date.now() < deadlineMs) {
    travelClipTimers.set(
      key,
      setTimeout(() => {
        travelClipTimers.delete(key);
        clearReturnClipWhenUnfinished(key, deadlineMs);
      }, 50),
    );
    return;
  }
  clearTravelClip(key);
}

/**
 * Start presentation-owned travel clip (D1/D2). Idempotent per pieceKey while alive.
 * Finish: hold → travel → fade; return: hold → travel (no finish-fade).
 */
function startTravelClip(key: string, kind: TravelClipKind, from: Cell, to: Cell): boolean {
  if (travelClipByKey.value.has(key)) {
    return false;
  }
  patchTravelClip(key, { kind, from: { ...from }, to: { ...to }, phase: 'hold' });
  addSuppressTransition(key);

  void (async () => {
    await nextTick();
    let clip = travelClipByKey.value.get(key);
    if (!clip || clip.phase !== 'hold') {
      return;
    }
    // Commit hold paint at `from` (layout + one frame), then advance by clip phase.
    void document.body.offsetHeight;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
    clip = travelClipByKey.value.get(key);
    if (!clip || clip.phase !== 'hold') {
      return;
    }
    removeSuppressTransition(key);
    patchTravelClip(key, { ...clip, phase: 'travel' });

    if (kind === 'finish') {
      travelClipTimers.set(
        key,
        setTimeout(() => {
          travelClipTimers.delete(key);
          const traveling = travelClipByKey.value.get(key);
          if (!traveling || traveling.phase !== 'travel') {
            return;
          }
          patchTravelClip(key, { ...traveling, phase: 'fade' });
          travelClipTimers.set(
            key,
            setTimeout(() => {
              travelClipTimers.delete(key);
              clearTravelClip(key);
            }, FINISH_FADE_MS),
          );
        }, FINISH_TRAVEL_MS),
      );
      return;
    }

    travelClipTimers.set(
      key,
      setTimeout(() => {
        travelClipTimers.delete(key);
        clearReturnClipWhenUnfinished(key, Date.now() + RETURN_CLIP_SYNC_GRACE_MS);
      }, MOVE_ANIM_MS),
    );
  })();
  return true;
}

/** Center dest for finish clip after catapult vanish (sync or queue travelTo). */
function resolveFinishClipTo(pieceKeyStr: string, fallback: Cell | null): Cell | null {
  const sync = syncCellForPieceKey(pieceKeyStr);
  if (sync && isCenterCell(sync.row, sync.col)) {
    return sync;
  }
  if (fallback && isCenterCell(fallback.row, fallback.col)) {
    return fallback;
  }
  const centers = CENTER_CELLS.value;
  if (centers.length > 0) {
    return { row: centers[0]!.row, col: centers[0]!.col };
  }
  return fallback;
}

function setCatapultPin(key: string, cell: Cell) {
  const next = new Map(catapultPinByPieceKey.value);
  next.set(key, cell);
  catapultPinByPieceKey.value = next;
}

function clearCatapultPin(key: string) {
  if (!catapultPinByPieceKey.value.has(key)) {
    return;
  }
  const next = new Map(catapultPinByPieceKey.value);
  next.delete(key);
  catapultPinByPieceKey.value = next;
}

function setCatapultVisual(key: string, cell: Cell) {
  const next = new Map(catapultVisualByKey.value);
  next.set(key, cell);
  catapultVisualByKey.value = next;
}

function clearCatapultVisual(key: string) {
  if (!catapultVisualByKey.value.has(key)) {
    return;
  }
  const next = new Map(catapultVisualByKey.value);
  next.delete(key);
  catapultVisualByKey.value = next;
}

function addSuppressTransition(key: string) {
  const next = new Set(suppressPieceTransitionKeys.value);
  next.add(key);
  suppressPieceTransitionKeys.value = next;
}

function removeSuppressTransition(key: string) {
  if (!suppressPieceTransitionKeys.value.has(key)) {
    return;
  }
  const next = new Set(suppressPieceTransitionKeys.value);
  next.delete(key);
  suppressPieceTransitionKeys.value = next;
}

function resolveFlingPieceKey(
  firstCell: Cell,
  prev: {
    pieces: Array<{ key: string; row: number; col: number }>;
    finished: string[];
  },
  next: {
    pieces: Array<{ key: string; row: number; col: number }>;
    finished: string[];
  },
): string | null {
  const prevByKey = new Map(prev.pieces.map((p) => [p.key, p]));
  const nextByKey = new Map(next.pieces.map((p) => [p.key, p]));
  const prevFinished = new Set(prev.finished);
  const known = lastKnownBoardCellByKey.value;

  // Prefer piece that left the catapult cell (coords transition), not "still on cell".
  for (const [key, before] of prevByKey) {
    if (before.row !== firstCell.row || before.col !== firstCell.col) {
      continue;
    }
    const after = nextByKey.get(key);
    if (!after || after.row !== before.row || after.col !== before.col) {
      return key;
    }
    if (next.finished.includes(key) && !prevFinished.has(key)) {
      return key;
    }
  }

  for (const p of prev.pieces) {
    if (p.row === firstCell.row && p.col === firstCell.col) {
      return p.key;
    }
  }
  for (const p of next.pieces) {
    if (p.row === firstCell.row && p.col === firstCell.col) {
      return p.key;
    }
  }
  for (const fk of next.finished) {
    if (prevFinished.has(fk)) {
      continue;
    }
    const prevPos = prevByKey.get(fk);
    if (prevPos && prevPos.row === firstCell.row && prevPos.col === firstCell.col) {
      return fk;
    }
  }

  // last-known / pin / visual at catapult cell (split-mirror fallback).
  for (const [key, cell] of known) {
    if (cell.row === firstCell.row && cell.col === firstCell.col) {
      if (prevByKey.has(key) || nextByKey.has(key) || next.finished.includes(key)) {
        return key;
      }
    }
  }
  const pin = catapultPinByPieceKey.value;
  for (const [key, cell] of pin) {
    if (cell.row === firstCell.row && cell.col === firstCell.col) {
      return key;
    }
  }
  const visual = catapultVisualByKey.value;
  for (const [key, cell] of visual) {
    if (cell.row === firstCell.row && cell.col === firstCell.col) {
      return key;
    }
  }

  const moved: string[] = [];
  for (const p of next.pieces) {
    const before = prevByKey.get(p.key);
    if (!before || before.row !== p.row || before.col !== p.col) {
      moved.push(p.key);
    }
  }
  for (const fk of next.finished) {
    if (prevFinished.has(fk)) {
      continue;
    }
    if (prevByKey.has(fk) && !moved.includes(fk)) {
      moved.push(fk);
    }
  }
  if (moved.length === 1) {
    return moved[0]!;
  }
  for (const k of moved) {
    const before = prevByKey.get(k);
    if (!before) {
      continue;
    }
    if (before.row === firstCell.row && before.col === firstCell.col) {
      return k;
    }
    if (chebyshevDistance(before, firstCell) <= 1) {
      return k;
    }
  }
  return null;
}

function cellEquals(a: Cell, b: Cell): boolean {
  return a.row === b.row && a.col === b.col;
}

function visualCellForPiece(key: string): Cell | null {
  return (
    catapultPinByPieceKey.value.get(key) ??
    catapultVisualByKey.value.get(key) ??
    lastKnownBoardCellByKey.value.get(key) ??
    syncCellForPieceKey(key)
  );
}

/** Cancel own move lock — catapult queue owns land→overlay→fling (SC-BOARD-28). */
function yieldMoveAnimToCatapult() {
  if (moveAnimTimer !== undefined) {
    clearTimeout(moveAnimTimer);
    moveAnimTimer = undefined;
  }
  moveAnimating.value = false;
  // Catapult visual owns busy; drop intent lock so settle is not needed.
  clearPipelineSettleTimer();
  boardPipelineLock.value = false;
}

async function doubleRaf(): Promise<void> {
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

/**
 * Synthesize arrival onto the catapult cell when sync already relocated (SC-BOARD-28).
 * Spectators and seated non-actors use the same path.
 */
async function runLandBeforeOverlay(pieceKeyStr: string, from: Cell, to: Cell) {
  if (cellEquals(from, to)) {
    addSuppressTransition(pieceKeyStr);
    clearCatapultVisual(pieceKeyStr);
    setCatapultPin(pieceKeyStr, to);
    await nextTick();
    removeSuppressTransition(pieceKeyStr);
    return;
  }

  addSuppressTransition(pieceKeyStr);
  clearCatapultPin(pieceKeyStr);
  setCatapultVisual(pieceKeyStr, from);
  await nextTick();
  void document.body.offsetHeight;
  await doubleRaf();
  removeSuppressTransition(pieceKeyStr);

  setCatapultVisual(pieceKeyStr, to);
  await catapultDelay(MOVE_ANIM_MS);

  addSuppressTransition(pieceKeyStr);
  clearCatapultVisual(pieceKeyStr);
  setCatapultPin(pieceKeyStr, to);
  await nextTick();
  removeSuppressTransition(pieceKeyStr);
}

function enqueueCatapultPresentations(
  next: {
    revealing: string[];
    broken: string[];
    pieces: Array<{ key: string; row: number; col: number }>;
    finished: string[];
  },
  prev: {
    revealing: string[];
    broken: string[];
    pieces: Array<{ key: string; row: number; col: number }>;
    finished: string[];
  },
) {
  const prevRevealing = new Set(prev.revealing);
  const orderedNew = next.revealing.filter(
    (key) => !prevRevealing.has(key) && !catapultEnqueuedKeys.has(key),
  );
  if (orderedNew.length === 0) {
    return;
  }

  const firstCell = parseCellKey(orderedNew[0]!);
  if (!firstCell) {
    return;
  }

  // D13: never silent-skip — enqueue overlay even without piece attribution.
  const pk = resolveFlingPieceKey(firstCell, prev, next);

  const brokenSet = new Set(next.broken);
  const prevPos = pk ? prev.pieces.find((p) => p.key === pk) : undefined;
  const nextPos = pk ? next.pieces.find((p) => p.key === pk) : undefined;
  const finishes = pk !== null && next.finished.includes(pk) && !prev.finished.includes(pk);
  let finalPos: Cell | null = nextPos ? { row: nextPos.row, col: nextPos.col } : null;
  if (!finalPos && finishes && pk) {
    finalPos = syncCellForPieceKey(pk);
  }

  const cells: Cell[] = [];
  for (const key of orderedNew) {
    const cell = parseCellKey(key);
    if (!cell) {
      return;
    }
    cells.push(cell);
  }

  // Land-from: prev coords when not already on first catapult cell (SC-BOARD-28).
  let chainLandFrom: Cell | null = null;
  if (pk && prevPos) {
    if (!cellEquals(prevPos, firstCell)) {
      chainLandFrom = { row: prevPos.row, col: prevPos.col };
    }
  } else if (pk) {
    const visual = visualCellForPiece(pk);
    if (visual && !cellEquals(visual, firstCell)) {
      chainLandFrom = visual;
    }
  }

  const newItems: CatapultQueueItem[] = [];
  for (let i = 0; i < orderedNew.length; i++) {
    const key = orderedNew[i]!;
    const cell = cells[i]!;
    const broken = brokenSet.has(key);
    catapultEnqueuedKeys.add(key);

    let travelTo: Cell | null = null;
    if (pk && !broken) {
      if (i < cells.length - 1) {
        travelTo = cells[i + 1]!;
      } else if (finalPos && (finalPos.row !== cell.row || finalPos.col !== cell.col)) {
        travelTo = finalPos;
      }
    }

    const itemFinishes =
      pk !== null && finishes && i === orderedNew.length - 1 && !broken && Boolean(travelTo);

    // First hop may need synthesized land; later chain hops land via prior fling travel.
    const landFrom = i === 0 ? chainLandFrom : null;

    newItems.push({
      key,
      row: cell.row,
      col: cell.col,
      broken,
      pieceKey: pk,
      landFrom,
      travelTo,
      finishes: itemFinishes,
    });
  }

  // Training: static hold + pause ASAP before presentation budget (D5 / SC-BOARD-100).
  const firstKey = orderedNew[0]!;
  if (
    !catapultTrainingHoldItems.value &&
    isOwnCatapultReveal(firstKey, pk) &&
    !gameOnboarding.isBundleDone('catapult')
  ) {
    beginTrainingPause();
    holdCatapultForTraining(newItems);
    return;
  }

  for (const item of newItems) {
    catapultQueue.push(item);
  }

  // Hold at landFrom (or catapult cell) so sync dest does not flash (SC-BOARD-25/28).
  if (!catapultPlaying) {
    const head = catapultQueue[0];
    if (head?.pieceKey) {
      yieldMoveAnimToCatapult();
      addSuppressTransition(head.pieceKey);
      clearCatapultVisual(head.pieceKey);
      const hold = head.landFrom ?? { row: head.row, col: head.col };
      setCatapultPin(head.pieceKey, hold);
    }
  }

  refreshCatapultPresentationBusy();
  void pumpCatapultQueue();
}

async function pumpCatapultQueue() {
  if (catapultPlaying) {
    return;
  }
  const item = catapultQueue[0];
  if (!item) {
    refreshCatapultPresentationBusy();
    flushPendingGrilleDrops();
    return;
  }
  catapultPlaying = true;
  refreshCatapultPresentationBusy();
  try {
    await runCatapultPresentation(item);
  } finally {
    catapultQueue.shift();
    catapultPlaying = false;
    refreshCatapultPresentationBusy();
    void pumpCatapultQueue();
  }
}

async function runCatapultPresentation(item: CatapultQueueItem) {
  const catapultCell: Cell = { row: item.row, col: item.col };

  if (item.pieceKey) {
    yieldMoveAnimToCatapult();

    const landFrom = item.landFrom;
    if (landFrom && !cellEquals(landFrom, catapultCell)) {
      await runLandBeforeOverlay(item.pieceKey, landFrom, catapultCell);
    } else {
      // Already on cell (post-rescue / after prior hop) — pin, no fake step.
      addSuppressTransition(item.pieceKey);
      clearCatapultVisual(item.pieceKey);
      setCatapultPin(item.pieceKey, catapultCell);
      await nextTick();
      removeSuppressTransition(item.pieceKey);
    }
  }

  catapultOverlays.value = [
    {
      key: item.key,
      row: item.row,
      col: item.col,
      broken: item.broken,
      showBroken: false,
      phase: item.broken ? 'intact' : 'fade',
    },
  ];
  refreshCatapultPresentationBusy();

  if (item.broken) {
    await catapultDelay(CATAPULT_BROKEN_HOLD_MS);
    catapultOverlays.value = catapultOverlays.value.map((c) =>
      c.key === item.key ? { ...c, showBroken: true, phase: 'broken-hold' as const } : c,
    );
    await catapultDelay(CATAPULT_BROKEN_HOLD_MS);
    catapultOverlays.value = catapultOverlays.value.map((c) =>
      c.key === item.key ? { ...c, phase: 'vanish' as const } : c,
    );
    await catapultDelay(CATAPULT_BROKEN_VANISH_MS);
  } else {
    await catapultDelay(CATAPULT_ANIM_MS);
  }

  catapultOverlays.value = catapultOverlays.value.filter((c) => c.key !== item.key);
  refreshCatapultPresentationBusy();

  // After vanish: always finish travel if finished/center (even when finish sync
  // arrived after reveal enqueue — SC-FINISH-20 / SC-BOARD-31).
  if (item.pieceKey && shouldFinishTravelAfterVanish(item)) {
    await releaseDeferredFinishAfterVanish(item.pieceKey, catapultCell, item.travelTo);
  } else if (item.pieceKey && item.travelTo) {
    await runDeferredFlingTravel(item);
  } else if (item.pieceKey) {
    clearCatapultPin(item.pieceKey);
    clearCatapultVisual(item.pieceKey);
  }
}

async function runDeferredFlingTravel(item: CatapultQueueItem) {
  const to = item.travelTo;
  if (!to || !item.pieceKey) {
    return;
  }
  flingTravelActive.value = true;
  const from: Cell = { row: item.row, col: item.col };

  // Re-check finish/center at travel time (paced finish may land mid-overlay).
  if (shouldFinishTravelAfterVanish(item)) {
    await releaseDeferredFinishAfterVanish(item.pieceKey, from, to);
    flingTravelActive.value = false;
    return;
  }

  // Hold pin one frame, then release toward travelTo (sync may already be past).
  addSuppressTransition(item.pieceKey);
  setCatapultPin(item.pieceKey, from);
  await nextTick();
  void document.body.offsetHeight;
  await doubleRaf();
  removeSuppressTransition(item.pieceKey);

  clearCatapultPin(item.pieceKey);
  const syncPos = syncCellForPieceKey(item.pieceKey);
  if (syncPos && syncPos.row === to.row && syncPos.col === to.col) {
    clearCatapultVisual(item.pieceKey);
  } else {
    setCatapultVisual(item.pieceKey, to);
  }

  await catapultDelay(MOVE_ANIM_MS + 50);
  flingTravelActive.value = false;
}

/**
 * Catapult→center: start finish clip from catapult cell after vanish (D2 / SC-FINISH-19/20).
 * Start clip before clearing pin so finished stays visible (SC-FINISH-36/37).
 */
async function releaseDeferredFinishAfterVanish(
  pieceKeyStr: string,
  from: Cell,
  travelTo: Cell | null,
) {
  const to = resolveFinishClipTo(pieceKeyStr, travelTo);
  const started = to ? startTravelClip(pieceKeyStr, 'finish', from, to) : false;
  // Clear pin only when clip owns visibility (or already had a clip). Otherwise keep
  // catapult ownership so early finished does not drop (SC-FINISH-37).
  if (started || travelClipByKey.value.has(pieceKeyStr)) {
    clearCatapultPin(pieceKeyStr);
    clearCatapultVisual(pieceKeyStr);
  }
  await catapultDelay(FINISH_TRAVEL_MS + FINISH_FADE_MS + 50);
  // Queue hop done — drop leftover pin if clip never started (no center dest).
  clearCatapultPin(pieceKeyStr);
  clearCatapultVisual(pieceKeyStr);
}

/**
 * Mirror trapped → chrome grille drop/rise on strip slots (SC-PIECE-31 / D8).
 * Mid-join / remount shows hold without drop (same as board).
 */
watch(
  () => {
    if (!mySeat.value) {
      return '';
    }
    return mySeat.value.pieces
      .filter((p) => p.trapped && !p.finished)
      .map((p) => p.pieceId)
      .sort()
      .join(',');
  },
  (nextStr, prevStr) => {
    const nextSet = new Set(nextStr ? nextStr.split(',') : []);
    const prevSet = new Set(prevStr ? prevStr.split(',') : []);
    const isInitial = prevStr === undefined;
    const nextMap: Partial<Record<string, GrillePhase>> = {
      ...chromeGrilleByPieceId.value,
    };

    for (const side of nextSet) {
      if (prevSet.has(side)) {
        continue;
      }
      nextMap[side] = isInitial ? 'hold' : 'drop';
      const existing = chromeGrilleTimers.get(side);
      if (existing !== undefined) {
        clearTimeout(existing);
      }
      if (!isInitial) {
        chromeGrilleTimers.set(
          side,
          setTimeout(() => {
            chromeGrilleTimers.delete(side);
            if (chromeGrilleByPieceId.value[side] === 'drop') {
              chromeGrilleByPieceId.value = {
                ...chromeGrilleByPieceId.value,
                [side]: 'hold',
              };
            }
          }, GRILLE_ANIM_MS),
        );
      }
    }

    for (const side of prevSet) {
      if (nextSet.has(side)) {
        continue;
      }
      nextMap[side] = 'rise';
      const existing = chromeGrilleTimers.get(side);
      if (existing !== undefined) {
        clearTimeout(existing);
      }
      chromeGrilleTimers.set(
        side,
        setTimeout(() => {
          chromeGrilleTimers.delete(side);
          const rest = { ...chromeGrilleByPieceId.value };
          delete rest[side];
          chromeGrilleByPieceId.value = rest;
        }, GRILLE_ANIM_MS),
      );
    }

    chromeGrilleByPieceId.value = nextMap;
  },
  { immediate: true },
);

/**
 * +N fall when private delivered knowledge grows (SC-PRESENCE-51; piece-finish transfer).
 * Skip the transition that arms `knowledgeSynced` after attach/rejoin so baseline
 * restore (0 → N) does not look like a grant.
 */
watch(
  () => [game.knowledgeSynced, game.knowledgeDelivered] as const,
  ([synced, next], prevTuple) => {
    if (!synced) {
      return;
    }
    const prevSynced = prevTuple?.[0];
    const prev = prevTuple?.[1];
    if (!prevSynced) {
      return;
    }
    if (typeof prev === 'number' && next > prev) {
      pushKnowledgeFall(next - prev);
    }
  },
);

/**
 * Track last unfinished non-center board cell — mirror only for observed finish `from` (D2/D3).
 * Never record a center cell as `from` (sync may land there before finished).
 */
watch(
  () =>
    game.unfinishedBoardPieces.map((p) => ({
      key: pieceKey(p.sessionId, p.pieceId),
      row: p.row,
      col: p.col,
    })),
  (pieces) => {
    const next = new Map(lastKnownBoardCellByKey.value);
    for (const p of pieces) {
      if (isCenterCell(p.row, p.col)) {
        continue;
      }
      next.set(p.key, { row: p.row, col: p.col });
    }
    lastKnownBoardCellByKey.value = next;
  },
  { flush: 'sync', immediate: true },
);

/**
 * Observed finish/return transitions → start travel clip (D2).
 * Own click/return and catapult-after-vanish also start clips; start is idempotent.
 * Catapult-owned pieces wait until vanish (SC-FINISH-19/20/37). Mid-join omit.
 */
watch(
  () =>
    game.seats.flatMap((s) =>
      s.pieces.filter((p) => p.finished).map((p) => pieceKey(s.sessionId, p.pieceId)),
    ),
  (finishedKeys, prevKeys) => {
    if (prevKeys === undefined) {
      return;
    }
    const prev = new Set(prevKeys);
    const nextFinished = new Set(finishedKeys);

    for (const key of finishedKeys) {
      if (prev.has(key)) {
        continue;
      }
      // Already started (own click) or catapult pre-clip owns visibility until vanish.
      if (travelClipByKey.value.has(key) || catapultOwnsPiece(key)) {
        continue;
      }

      const lastKnown = lastKnownBoardCellByKey.value.get(key);
      if (!lastKnown || isCenterCell(lastKnown.row, lastKnown.col)) {
        // Mid-join / unknown from — omit travel (D2).
        continue;
      }
      const to = syncCellForPieceKey(key);
      if (!to || !isCenterCell(to.row, to.col)) {
        continue;
      }
      startTravelClip(key, 'finish', lastKnown, to);
    }

    // Return-from-finish: piece left finished set → travel nearest center → ring (SC-FINISH-15).
    for (const key of prev) {
      if (nextFinished.has(key)) {
        continue;
      }
      const existing = travelClipByKey.value.get(key);
      // Own/optimistic return clip already covering travel — leave it.
      if (existing?.kind === 'return') {
        continue;
      }
      // Cancel in-flight finish clip if returning mid-travel.
      if (existing?.kind === 'finish') {
        clearTravelClip(key);
      }

      const colon = key.indexOf(':');
      if (colon <= 0) {
        continue;
      }
      const sessionId = key.slice(0, colon);
      const side = key.slice(colon + 1);
      const seat = game.seats.find((s) => s.sessionId === sessionId);
      const piece = seat?.pieces.find((p) => p.pieceId === side && !p.finished);
      if (!piece) {
        continue;
      }
      const to: Cell = { row: piece.row, col: piece.col };
      const from = nearestCenterCell(to);
      startTravelClip(key, 'return', from, to);
    }

    // Drop selection if the selected piece just finished (SC-MOVE-24).
    if (selectedPieceId.value && mySeat.value) {
      const sel = mySeat.value.pieces.find((p) => p.pieceId === selectedPieceId.value);
      if (sel && isFinishedPiece(sel)) {
        selectedPieceId.value = null;
      }
    }
  },
  { flush: 'sync' },
);

/**
 * Match end for this seat: abort any open game tour, unfreeze, and mark the
 * whole game-training catalog done — even bundles that never triggered
 * (jail/catapult/wrong/…). People gate lifts without Lobby «Завершить».
 */
function completeGameTrainingOnMatchEnd() {
  if (gameOnboarding.isFullyComplete) {
    return;
  }
  pendingGameBundles.value = [];
  if (driveBundleId.value != null || game.trainingPauseActive || catapultTrainingHoldItems.value) {
    cleanupAbortedGameTour();
    try {
      driver.clear('game');
    } catch {
      // mock / plugin edge
    }
  }
  gameOnboarding.markAllDone();
}

/**
 * Own finishPlace 0→1 → knowledge modal (SC-FINISH-31/34; D6/D8).
 * Same chrome for full finish and penultimate cut; multi embeds live standings
 * + provisional/final place (not schema finishPlace rank).
 * Body binds live `game.knowledgeDelivered` (schema authoritative) so a late
 * private `knowledge` write-through after finishPlace still updates the modal.
 * Skip initial sync (already finished mid-join / remount).
 * Also completes remaining game-onboarding bundles (match end).
 */
watch(
  () => mySeat.value?.finishPlace ?? 0,
  (place, prev) => {
    if (typeof prev === 'number' && prev === 0 && place > 0) {
      knowledgeModalOpen.value = true;
      completeGameTrainingOnMatchEnd();
    }
  },
);

// Close say picker if we lose seat / go offline / lose ready eligibility context.
watch(
  () => {
    const seat = game.seats.find((s) => s.sessionId === game.sessionId);
    return Boolean(seat?.connected);
  },
  (ok) => {
    if (!ok) {
      sayPickerOpen.value = false;
    }
  },
);

// —— Game training Driver (design D2/D3/D5/D6 / SC-GAMEON-02…15) ——

function captureFrozenTurnRing() {
  if (game.turnUntil > 0 && game.turnBudgetSeconds > 0) {
    frozenTurnRingSeconds.value = turnRemainingSeconds(
      game.turnUntil,
      game.turnBudgetSeconds,
      Date.now(),
    );
    return;
  }
  if (game.turnBudgetSeconds > 0) {
    frozenTurnRingSeconds.value = game.turnBudgetSeconds;
    return;
  }
  frozenTurnRingSeconds.value = null;
}

function beginTrainingPause() {
  if (!game.trainingPauseActive) {
    captureFrozenTurnRing();
  }
  game.sendTrainingPause(true);
}

function endTrainingPause() {
  // Always attempt clear while the room is live — soft-drop `_resetRoomState`
  // can clear the local flag while the server still owns the pause (SC-GAMEON-15).
  if (game.room) {
    game.sendTrainingPause(false);
  }
  frozenTurnRingSeconds.value = null;
}

/**
 * After reload/soft-reconnect the server may still own trainingPause while the
 * client has no open tour — clear so the board is not frozen forever.
 */
function clearStaleTrainingPauseIfIdle() {
  if (driveBundleId.value != null || catapultTrainingHoldItems.value != null) {
    return;
  }
  if (game.room) {
    game.sendTrainingPause(false);
  }
  frozenTurnRingSeconds.value = null;
}

/** Keep pause while catapult hold still needs the trap pipeline frozen. */
function maybeEndTrainingPause(endingBundle: GameOnboardingBundleId | null) {
  const catapultHeld =
    catapultTrainingHoldItems.value != null && !gameOnboarding.isBundleDone('catapult');
  if (catapultHeld && endingBundle !== 'catapult') {
    return;
  }
  endTrainingPause();
}

function queueGameBundle(bundleId: GameOnboardingBundleId) {
  if (gameOnboarding.isBundleDone(bundleId) || !canOfferGameTraining()) {
    return;
  }
  if (driveBundleId.value === bundleId) {
    return;
  }
  if (!pendingGameBundles.value.includes(bundleId)) {
    pendingGameBundles.value = [...pendingGameBundles.value, bundleId];
  }
  void pumpPendingGameBundles();
}

async function pumpPendingGameBundles() {
  if (gameHintStartLocked || driveBundleId.value != null) {
    return;
  }
  while (pendingGameBundles.value.length > 0) {
    const next = pendingGameBundles.value[0]!;
    if (gameOnboarding.isBundleDone(next)) {
      pendingGameBundles.value = pendingGameBundles.value.slice(1);
      continue;
    }
    const started = await startGameBundle(next);
    if (started) {
      pendingGameBundles.value = pendingGameBundles.value.slice(1);
    } else {
      // Failed to arm tour — drop ASAP jail pause so the table is not frozen.
      clearStaleTrainingPauseIfIdle();
    }
    // If not started (busy / not offerable), leave head in queue for a later pump.
    break;
  }
}

function buildGameDriverStep(
  step: GameOnboardingStepDef,
  index: number,
  segment: readonly GameOnboardingStepDef[],
  bundleId: GameOnboardingBundleId,
) {
  const isLast = index === segment.length - 1;
  return {
    scope: 'game' as const,
    index,
    target: () => document.querySelector(step.target),
    disableActiveInteraction: true as const,
    onHighlighted: () => {
      gameOnboarding.setActiveBundleId(bundleId);
    },
    popover: {
      description: t(step.copyKey),
      doneBtnText: t('lobby.onboarding.done'),
      nextBtnText: t('lobby.onboarding.next'),
      prevBtnText: t('lobby.onboarding.prev'),
      // Back disabled on first step (SC-GAMEON-12).
      disableButtons: index === 0 ? (['previous'] as const) : undefined,
      onNextClick: (_el: Element | undefined, _step: DriveStep, opts: HookOpts) => {
        if (!isLast) {
          opts.driver.moveNext();
          return;
        }
        completeBundleAndDestroy(bundleId, opts.driver);
      },
      onPrevClick: (_el: Element | undefined, _step: DriveStep, opts: HookOpts) => {
        opts.driver.movePrevious();
      },
      // Mid-dismiss ≠ mark (design D2 / SC-GAMEON-13 inverse).
      onCloseClick: (_el: Element | undefined, _step: DriveStep, opts: HookOpts) => {
        abortBundleTour(opts.driver);
      },
      onDoneClick: (_el: Element | undefined, _step: DriveStep, opts: HookOpts) => {
        completeBundleAndDestroy(bundleId, opts.driver);
      },
    },
  };
}

const activeDriverSteps = computed(() => {
  const bundleId = driveBundleId.value;
  if (!bundleId) {
    return [];
  }
  return driveSegmentSteps.value.map((step, index) =>
    buildGameDriverStep(step, index, driveSegmentSteps.value, bundleId),
  );
});

function completeBundleAndDestroy(bundleId: GameOnboardingBundleId, driverInstance: Driver) {
  gameOnboarding.markBundleDone(bundleId);
  gameOnboarding.clearActiveBundleId();
  driveSegmentSteps.value = [];
  driveBundleId.value = null;
  const heldCatapult = bundleId === 'catapult';
  maybeEndTrainingPause(bundleId);
  try {
    driverInstance.destroy();
  } catch {
    // mock / plugin edge
  }
  setActiveDriverScope(null);
  if (heldCatapult) {
    releaseCatapultTrainingHold();
  }
  void pumpPendingGameBundles();
}

/**
 * Clear drive state + training pause without marking done.
 * Used by popover Close and by Driver `onDestroyed` (overlay / Esc — no onCloseClick).
 * Idempotent when already cleared (destroy after abort/complete).
 */
function cleanupAbortedGameTour() {
  if (driveBundleId.value == null && !game.trainingPauseActive) {
    // Catapult hold alone: still release if destroy raced after abort cleared id.
    if (catapultTrainingHoldItems.value != null) {
      releaseCatapultTrainingHold();
    }
    return;
  }
  const ending = driveBundleId.value;
  const heldCatapult = ending === 'catapult' || catapultTrainingHoldItems.value != null;
  gameOnboarding.clearActiveBundleId();
  driveSegmentSteps.value = [];
  driveBundleId.value = null;
  maybeEndTrainingPause(ending);
  setActiveDriverScope(null);
  if (heldCatapult) {
    releaseCatapultTrainingHold();
  }
  void pumpPendingGameBundles();
}

function abortBundleTour(driverInstance?: Driver) {
  cleanupAbortedGameTour();
  try {
    if (driverInstance) {
      driverInstance.destroy();
    } else {
      driver.clear('game');
    }
  } catch {
    // mock / plugin edge
  }
}

function canOfferGameTraining(): boolean {
  return Boolean(mySeat.value) && !mySeat.value?.isBot && game.phase === 'playing';
}

/** @returns true when the tour was armed (caller may dequeue). */
async function startGameBundle(bundleId: GameOnboardingBundleId): Promise<boolean> {
  if (
    gameHintStartLocked ||
    driveBundleId.value != null ||
    gameOnboarding.isBundleDone(bundleId) ||
    !canOfferGameTraining()
  ) {
    return false;
  }
  gameHintStartLocked = true;
  const steps = stepsForBundle(bundleId, { maxSeats: Number(game.maxSeats) || 1 });
  if (steps.length === 0) {
    gameHintStartLocked = false;
    return false;
  }
  // Pause ASAP before paint waits (trap budgets — design D3/D5 / SC-GAMEON-15).
  beginTrainingPause();
  gameOnboarding.setActiveBundleId(bundleId);
  driveBundleId.value = bundleId;
  driveSegmentSteps.value = steps;
  driveSegmentKey.value += 1;
  gameHintStartLocked = false;

  await nextTick();
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });
  if (driveBundleId.value !== bundleId) {
    // Aborted during wait — pause should already be cleared by abort path.
    return false;
  }
  setActiveDriverScope('game');
  try {
    driver.refresh('game');
    driver.start('game');
  } catch {
    // Driver failed to start — do not leave the table frozen.
    abortBundleTour();
    return false;
  }
  return true;
}

function releaseCatapultTrainingHold() {
  const items = catapultTrainingHoldItems.value;
  catapultTrainingHoldItems.value = null;
  catapultTrainingHoldKey.value = null;
  // Clear static overlay; normal queue will re-present.
  catapultOverlays.value = [];
  refreshCatapultPresentationBusy();
  if (!items || items.length === 0) {
    return;
  }
  for (const item of items) {
    catapultQueue.push(item);
  }
  const head = catapultQueue[0];
  if (head?.pieceKey && !catapultPlaying) {
    yieldMoveAnimToCatapult();
    addSuppressTransition(head.pieceKey);
    clearCatapultVisual(head.pieceKey);
    const hold = head.landFrom ?? { row: head.row, col: head.col };
    setCatapultPin(head.pieceKey, hold);
  }
  refreshCatapultPresentationBusy();
  void pumpCatapultQueue();
}

/** Own piece key for a board cell, if any. */
function ownPieceKeyOnCell(row: number, col: number): string | null {
  const seat = mySeat.value;
  if (!seat || !game.sessionId) {
    return null;
  }
  const piece = seat.pieces.find((p) => !p.finished && p.row === row && p.col === col);
  return piece ? pieceKey(game.sessionId, piece.pieceId) : null;
}

function isOwnCatapultReveal(cellKeyStr: string, pieceKeyStr: string | null): boolean {
  if (!game.sessionId || gameOnboarding.isBundleDone('catapult')) {
    return false;
  }
  if (pieceKeyStr && pieceKeyStr.startsWith(`${game.sessionId}:`)) {
    return true;
  }
  const cell = parseCellKey(cellKeyStr);
  if (!cell) {
    return false;
  }
  return ownPieceKeyOnCell(cell.row, cell.col) != null;
}

function holdCatapultForTraining(items: CatapultQueueItem[]) {
  if (items.length === 0) {
    return;
  }
  const first = items[0]!;
  catapultTrainingHoldItems.value = items;
  catapultTrainingHoldKey.value = first.key;
  // Static intact catapult — no fade/fling yet (D5 / SC-BOARD-100 / SC-GAMEON-10).
  catapultOverlays.value = [
    {
      key: first.key,
      row: first.row,
      col: first.col,
      broken: false,
      showBroken: false,
      phase: 'intact',
    },
  ];
  if (first.pieceKey) {
    yieldMoveAnimToCatapult();
    addSuppressTransition(first.pieceKey);
    clearCatapultVisual(first.pieceKey);
    const hold = first.landFrom ?? { row: first.row, col: first.col };
    setCatapultPin(first.pieceKey, hold);
  }
  refreshCatapultPresentationBusy();
  queueGameBundle('catapult');
}

// Intro after countdown → playing (SC-GAMEON-02).
watch(
  () => game.phase,
  (phase, prev) => {
    if (phase === 'playing' && prev === 'countdown') {
      queueGameBundle('intro');
    }
  },
);

// Moves when legal cells appear (SC-GAMEON-03).
watch(
  () => legalTargets.value.length,
  (n) => {
    if (n > 0) {
      queueGameBundle('moves');
    }
  },
);

// Task modal on own land (SC-GAMEON-04).
watch(
  () => Boolean(game.openPeek && isPeekOwner.value),
  (open) => {
    if (open) {
      queueGameBundle('task');
    }
  },
);

// Answer after first card placed (SC-GAMEON-05).
watch(
  () => game.openPeek?.placements.length ?? 0,
  (n) => {
    if (n >= 1 && isPeekOwner.value) {
      queueGameBundle('answer');
    }
  },
);

// Correct / wrong via header game-status flash (SC-GAMEON-06/07); timeout ≠ wrong.
watch(
  () => game.peekStatusFlash?.kind ?? null,
  (kind) => {
    if (kind === 'correct') {
      queueGameBundle('correct');
      return;
    }
    if (kind === 'wrong') {
      queueGameBundle('wrong');
    }
  },
);

// Jail when own tourist trapped (SC-GAMEON-08) — pause ASAP only when idle
// (another open tour already holds pause; premature pause + failed start froze the table).
watch(
  () =>
    (mySeat.value?.pieces ?? [])
      .filter((p) => p.trapped && !p.finished)
      .map((p) => p.pieceId)
      .join(','),
  (ids, prev) => {
    if (!ids || ids === prev || gameOnboarding.isBundleDone('jail')) {
      return;
    }
    if (driveBundleId.value == null) {
      beginTrainingPause();
    }
    queueGameBundle('jail');
  },
);

// Rescue affordance (SC-GAMEON-09).
watch(
  () => rescueAffordances.value.length,
  (n) => {
    if (n > 0) {
      queueGameBundle('rescue');
    }
  },
);

// Finish when own tourist reaches finish (SC-GAMEON-11).
watch(
  () => myFinishedStripPieceIds.value.join(','),
  (ids, prev) => {
    if (!ids || ids === prev) {
      return;
    }
    queueGameBundle('finish');
  },
);

onMounted(async () => {
  // X / Esc destroy skips popover onCloseClick — still unfreeze (SC-GAMEON-15).
  registerGameTourDestroyCleanup(() => {
    cleanupAbortedGameTour();
  });
  // Overlay click = Далее / last-step Готово (not abort + restart).
  registerGameTourOverlayAdvance((driverInstance) => {
    const bundleId = driveBundleId.value;
    if (!bundleId) {
      if (driverInstance.hasNextStep()) {
        driverInstance.moveNext();
      } else {
        driverInstance.destroy();
      }
      return;
    }
    if (!driverInstance.isLastStep()) {
      driverInstance.moveNext();
      return;
    }
    completeBundleAndDestroy(bundleId, driverInstance);
  });

  // Warm-decode static play art early (D9 / SC-BOARD-96); errors swallowed inside.
  const warming = preloadGameImages();

  graceTick = setInterval(() => {
    nowMs.value = Date.now();
  }, 200);

  document.addEventListener('click', closeSayPicker);

  // room уже в Pinia после Lobby; иначе reconnect(token) → joinById (D3)
  // Keep preload parallel with room enter (SC-BOARD-96 / D9).
  await Promise.all([ensureTouristRoom(), warming]);
  await nextTick();
  pieceTransitionsReady.value = true;

  // Reload/reconnect: drop stale server pause before offering tours.
  clearStaleTrainingPauseIfIdle();

  // Remount mid-playing (reconnect): offer intro if still incomplete.
  if (game.phase === 'playing') {
    queueGameBundle('intro');
  }
});

// Soft drop: SDK may give up and fire onLeave → Pinia room null while still on Game.
// Retry localStorage reconnect within server grace (design D3).
// After reattach with an open bundle / catapult hold, re-assert trainingPause
// (local flag was cleared by onLeave → _resetRoomState; server may still be paused).
// Idle reattach: clear stale pause so F5 does not leave the board frozen.
watch(
  () => game.room,
  async (room, prev) => {
    if (room && (driveBundleId.value != null || catapultTrainingHoldItems.value != null)) {
      beginTrainingPause();
    } else if (room) {
      clearStaleTrainingPauseIfIdle();
    }
    if (room || !prev || game.consentedLeaving) {
      return;
    }
    sayPickerOpen.value = false;
    await ensureTouristRoom();
  },
);

onUnmounted(() => {
  registerGameTourDestroyCleanup(null);
  registerGameTourOverlayAdvance(null);
  document.removeEventListener('click', closeSayPicker);
  // End training pause + abort Driver without marking (SC-GAMEON-15 / design D3).
  if (driveBundleId.value != null || game.trainingPauseActive || catapultTrainingHoldItems.value) {
    gameOnboarding.clearActiveBundleId();
    driveSegmentSteps.value = [];
    driveBundleId.value = null;
    pendingGameBundles.value = [];
    catapultTrainingHoldItems.value = null;
    catapultTrainingHoldKey.value = null;
    endTrainingPause();
    try {
      driver.clear('game');
    } catch {
      // mock / plugin edge
    }
    setActiveDriverScope(null);
  }
  if (graceTick !== undefined) {
    clearInterval(graceTick);
    graceTick = undefined;
  }
  if (moveAnimTimer !== undefined) {
    clearTimeout(moveAnimTimer);
    moveAnimTimer = undefined;
  }
  clearPipelineSettleTimer();
  boardPipelineLock.value = false;
  for (const key of [...travelClipTimers.keys()]) {
    clearTravelClipTimers(key);
  }
  travelClipByKey.value = new Map();
  for (const timer of knowledgeFallTimers.values()) {
    clearTimeout(timer);
  }
  knowledgeFallTimers.clear();
  for (const timer of grilleTimers.values()) {
    clearTimeout(timer);
  }
  grilleTimers.clear();
  for (const timer of chromeGrilleTimers.values()) {
    clearTimeout(timer);
  }
  chromeGrilleTimers.clear();
  for (const timer of catapultDelayTimers) {
    clearTimeout(timer);
  }
  catapultDelayTimers.clear();
  catapultQueue.length = 0;
  catapultPlaying = false;
  catapultPresentationBusy.value = false;
  catapultOverlays.value = [];
  catapultPinByPieceKey.value = new Map();
  catapultVisualByKey.value = new Map();
  suppressPieceTransitionKeys.value = new Set();
  flingTravelActive.value = false;
  pendingGrilleDropKeys.value = new Set();
  rescueAnimOverride.value = null;
});
</script>

<style scoped>
/* Page column: board scroll region + sticky bottom HUD (D2/D3 / SC-PRESENCE-22). */
.game-page {
  flex: 1 1 auto;
  min-height: 100%;
  width: 100%;
  max-width: calc(10 * 60px + 9 * 2px);
  margin-inline: auto;
  align-items: stretch;
}

.game-board-region {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  /* Board region sits above sibling HUD; keep a small inset. */
  padding-bottom: 8px;
}

/* Opponents (seated) / all seats (spectator) above the board (SC-PRESENCE-02/03).
   Bubbles are absolute and may overlay the top of the board — no reserved gap. */
.presence-row--top {
  display: flex;
  flex-direction: row;
  flex-wrap: nowrap;
  justify-content: center;
  align-items: flex-start;
  gap: 48px;
  width: 100%;
  min-height: 96px;
  /* Reserve space under marker for bot «AI» caption (SC-PRESENCE-60; absolute top:100%). */
  margin-bottom: 22px;
  overflow: visible;
  pointer-events: none;
}

.presence-row--top .presence-slot {
  pointer-events: auto;
}

.game-hud {
  position: sticky;
  bottom: 0;
  z-index: 20;
  width: 100%;
  max-width: calc(10 * 60px + 9 * 2px);
  margin-inline: auto;
  overflow: visible;
  pointer-events: none;
  /* Translucent underlay — page art shows through (SC-PRESENCE-34 / SC-PACK-285 alpha). */
  background-color: rgba(255, 255, 255, 0.78);
  /* Narrow strip 2×2 vs wide row (SC-PIECE-32). */
  container-type: inline-size;
  container-name: game-hud;
}

body.body--dark .game-hud {
  background-color: rgba(18, 18, 18, 0.78);
}

/* Horizontal scroll on a wrapper — not on the bar — so Y chrome (say affordance /
   bubbles) is not clipped by browsers forcing overflow-y with overflow-x (SC-SAY-15). */
.game-hud__scroll {
  width: 100%;
  overflow-x: auto;
  padding-top: 160px;
  margin-top: -160px;
  padding-bottom: 8px;
  pointer-events: none;
}

.game-hud__bar {
  display: flex;
  flex-direction: row;
  flex-wrap: nowrap;
  align-items: flex-end;
  gap: 48px;
  width: max-content;
  min-width: 100%;
  min-height: 96px;
  overflow: visible;
  pointer-events: none;
}

.game-hud__bar--seated {
  justify-content: flex-start;
  /* Own + strip only — tight gap; 2×2 kicks in under ~420 so no primary scroll (SC-PIECE-32). */
  gap: 12px;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
}

.presence-slot {
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  overflow: visible;
  flex-shrink: 0;
  pointer-events: auto;
}

/* Own cluster: avatar | knowledge to the right (SC-PRESENCE-50).
   Gap ≥ focus half-hit past marker edge (~18px at left:100% + 36px hit). */
.presence-slot--own {
  flex-direction: row;
  align-items: center;
  justify-content: flex-start;
  gap: 24px;
}

/* Top-row delivered beside avatar (SC-PRESENCE-70) — same chrome family as own HUD. */
.presence-slot--with-knowledge {
  flex-direction: row;
  align-items: center;
  justify-content: flex-start;
  gap: 12px;
}

/* Public delivered knowledge beside every occupied avatar (SC-PRESENCE-50/70). */
.presence-knowledge {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 6px;
  pointer-events: auto;
  z-index: 3;
  flex-shrink: 0;
}

.knowledge-counter {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 48px;
  padding: 2px 8px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
}

body.body--dark .knowledge-counter {
  background: rgba(255, 255, 255, 0.14);
}

.knowledge-value {
  min-width: 1ch;
}

.budget-fall {
  position: absolute;
  left: 50%;
  top: -14px;
  transform: translateX(-50%);
  color: #81c784;
  font-size: 12px;
  font-weight: 700;
  pointer-events: none;
  /* ≈ KNOWLEDGE_FALL_MS / SC-PRESENCE-51 */
  animation: budget-fall-in 2s ease-in forwards;
}

@keyframes budget-fall-in {
  0% {
    opacity: 0;
    transform: translateX(-50%) translateY(-12px);
  }
  20% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translateX(-50%) translateY(10px);
  }
}

.presence-marker {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  /* Reserved outer chrome = PRESENCE_OUTER_PX (SC-PRESENCE-11). */
  width: 96px;
  height: 96px;
  flex-shrink: 0;
}

/* Bot «AI» caption under avatar (SC-PRESENCE-60 / D4). */
.presence-ai-caption {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  margin-top: 2px;
  white-space: nowrap;
  z-index: 2;
  pointer-events: none;
  line-height: 1.2;
}

.presence-progress--outer {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}

.presence-progress--inner {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 1;
  pointer-events: none;
}

.presence-marker--sayable {
  pointer-events: auto;
}

/* Ready top-left own only (SC-PRESENCE-14). */
.ready-affordance {
  position: absolute;
  top: -4px;
  left: -4px;
  z-index: 3;
  pointer-events: auto;
  border: none;
  border-radius: 12px;
  padding: 2px 8px;
  font-size: 11px;
  line-height: 1.3;
  white-space: nowrap;
  cursor: pointer;
  color: #fff;
  background: #43a047;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
}

.ready-affordance:hover {
  background: #388e3c;
}

.countdown-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.55);
  pointer-events: auto;
}

.countdown-overlay__card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 28px 36px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.95);
  color: #1a1a1a;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.35);
  text-align: center;
  max-width: min(90vw, 360px);
}

body.body--dark .countdown-overlay__card {
  background: rgba(40, 40, 40, 0.96);
  color: #f0f0f0;
}

.countdown-overlay__title {
  font-size: 1.15rem;
  font-weight: 600;
}

.countdown-overlay__seconds {
  font-size: 3.5rem;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

/* Avatar matches strip tourist image box 72px (SC-PRESENCE-13). */
.presence-avatar {
  position: relative;
  z-index: 2;
  width: 72px;
  height: 72px;
  object-fit: contain;
  border-radius: 50%;
  pointer-events: none;
}

/* Comic say bubbles toward board (SC-SAY-11/12) — not Notify toasts. */
.say-bubbles {
  position: absolute;
  z-index: 2;
  display: flex;
  gap: 4px;
  pointer-events: none;
  max-width: 140px;
  left: 50%;
  transform: translateX(-50%);
  align-items: center;
}

/* Top-row markers: stack below avatar toward board; newer closer (column-reverse + oldest→newest). */
.say-bubbles--top {
  top: calc(100% + 4px);
  bottom: auto;
  flex-direction: column-reverse;
}

/* Own bottom HUD: stack above avatar toward board; newer closer (column + oldest→newest). */
.say-bubbles--bottom {
  bottom: calc(100% + 4px);
  flex-direction: column;
}

.say-bubble {
  background: #fff;
  color: #212121;
  border: 1px solid rgba(0, 0, 0, 0.18);
  border-radius: 12px;
  padding: 4px 8px;
  font-size: 11px;
  line-height: 1.25;
  white-space: nowrap;
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}

body.body--dark .say-bubble {
  background: #2d2d2d;
  color: #f5f5f5;
  border-color: rgba(255, 255, 255, 0.18);
}

/* Illustrated board-action glyph fills the 36×36 transparent hit. Flag uses .my-tourist-finish-icon — unchanged. */
.board-action-icon {
  width: 36px;
  height: 36px;
  object-fit: contain;
  display: block;
  pointer-events: none;
}

/* Say affordance top-center / 12 o’clock — hit-center on marker circumference (SC-SAY-07 / SC-PRESENCE-33). */
.say-affordance {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 5;
  width: 36px;
  height: 36px;
  min-width: 36px;
  min-height: 36px;
  padding: 0;
  border: none;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  background: transparent;
  pointer-events: auto;
  flex-shrink: 0;
}

.say-affordance:hover,
.say-affordance:active {
  opacity: 0.85;
}

/*
 * Focus right-center / 3 o’clock — former end-turn slot (SC-PRESENCE-53/30/37).
 * Hit-center on marker circumference; glyph fills 36×36 transparent hit.
 */
.focus-affordance {
  position: absolute;
  top: 50%;
  left: 100%;
  transform: translate(-50%, -50%);
  z-index: 5;
  width: 36px;
  height: 36px;
  min-width: 36px;
  min-height: 36px;
  padding: 0;
  border: none;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  background: transparent;
  pointer-events: auto;
  flex-shrink: 0;
}

.focus-affordance:hover,
.focus-affordance:active {
  opacity: 0.85;
}

/* Shifted right so left edge of presets stays fully visible in HUD (SC-SAY-15). */
.say-picker {
  position: absolute;
  z-index: 6;
  left: 50%;
  bottom: calc(100% + 24px);
  transform: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 120px;
  padding: 6px;
  border-radius: 10px;
  background: #fff;
  border: 1px solid rgba(0, 0, 0, 0.14);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
  pointer-events: auto;
}

body.body--dark .say-picker {
  background: #2d2d2d;
  border-color: rgba(255, 255, 255, 0.16);
}

.say-picker__btn {
  border: none;
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  background: transparent;
  color: inherit;
}

.say-picker__btn:hover {
  background: rgba(33, 150, 243, 0.12);
}

.tourist-board {
  --gap: 2px;
  --cell: calc((100% - 9 * var(--gap)) / 10);
  position: relative;

  /* Height from aspect-ratio: % in grid-template-rows against auto height collapses to 0 */
  display: grid;
  grid-template-columns: repeat(10, 1fr);
  grid-template-rows: repeat(10, 1fr);
  gap: var(--gap);
  width: 100%;
  max-width: calc(10 * 60px + 9 * 2px);
  aspect-ratio: 1;
  /* Holes show page background — no board chrome fill */
  background: transparent;
  pointer-events: auto;
}

.tile {
  /* Skin silhouette — do not clip notched art with --radius: 2 (SC-BOARD-02). */
  border-radius: 0;
  background-size: 100% 100%;
  background-repeat: no-repeat;
  pointer-events: none;
  z-index: 0;
}

.tourist-board--interactive .tile {
  pointer-events: auto;
}

.tourist-board--interactive .tile--target {
  cursor: pointer;
}

/* Transparent Driver anchor: ±1 tile around selected piece (moves legal step). */
.legal-moves-onboarding-highlight {
  position: absolute;
  z-index: 1;
  pointer-events: none;
  left: calc(var(--pcol) * (var(--cell) + var(--gap)));
  top: calc(var(--prow) * (var(--cell) + var(--gap)));
  width: calc(var(--hl-cols) * var(--cell) + (var(--hl-cols) - 1) * var(--gap));
  height: calc(var(--hl-rows) * var(--cell) + (var(--hl-rows) - 1) * var(--gap));
}

.tile-start {
  background-image: var(--tile-skin-start);
}

.tile-task {
  background-image: var(--tile-skin-task);
  position: relative;
}

.tile-task.tile--flipped {
  background-image: var(--tile-skin-task-flipped);
}

.tile-difficulty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: clamp(14px, 40%, 28px);
  /* Readable on beige flip face (SC-BOARD-42 / D4). */
  color: #212121;
  text-shadow: none;
  pointer-events: none;
  z-index: 1;
}

/* Peek modal layout (SC-BOARD-50…54); slot/pool/dot chrome in app.scss. */
.peek-modal-card {
  width: min(380px, 92vw);
  max-width: min(400px, 92vw);
  border-radius: 18px;
  /* Match pack-card surface (dark #2a2a2a) — not raw Quasar dark card. */
  background: var(--pack-card-bg);
  color: var(--pack-card-fg);
}

.peek-modal-body {
  /* Visual Spec modal pad 16–20; bottom air lives in actions / spectator hint. */
  padding: 16px 18px 0;
}

.peek-diff-header {
  margin-bottom: 12px;
}

.peek-question {
  text-align: center;
  /* SC-BOARD-54: game peek only — ~1.5× prior 16px band (compose q-input untouched). */
  font-size: 24px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--pack-card-fg);
  margin: 0 0 14px;
}

/* Growing answer strip — reserved one-entry height; horizontal scroll (SC-BOARD-89/91). */
.peek-slots {
  display: flex;
  flex-wrap: nowrap;
  justify-content: center;
  align-items: stretch;
  gap: 8px;
  margin: 0 0 14px;
  overflow-x: auto;
  overflow-y: hidden;
  /* ≈ one portrait mini (half-size band × AR 156∶206). */
  min-height: calc(var(--peek-tile-max-w, 43px) * 206 / 156);
  padding-bottom: 2px;
}

.peek-slots .peek-slot--portrait {
  flex-shrink: 0;
}

.peek-answer-pool {
  margin: 0 0 4px;
}

.peek-modal-actions {
  /* pool → submit rhythm 12–16 (+ pool mb 4 ≈ 16). */
  padding: 12px 18px 16px;
}

/* Beat Quasar `.q-btn` min-height 2.572em so Spec 28–36 / action-h 30 sticks. */
.peek-modal-actions :deep(.q-btn.peek-submit-btn),
.peek-submit-btn {
  width: 100%;
  min-height: 28px;
  height: var(--pack-card-action-h, 30px);
  max-height: 36px;
  /* Spec pad 0 0.4–0.8rem + pack-action slim chrome (strip Quasar default pad). */
  padding: 0 0.6rem;
  font-size: 0.78rem;
  font-weight: 600;
  line-height: 1.2;
}

.peek-spectator-hint {
  /* pool mb 4 + top 12 ≈ Spec pool→spectator 12–16 */
  padding: 12px 18px 16px;
}

/* Removed task cells = page background hole; still landable / may be `.tile--target` (SC-BOARD-11/12/15). */
.tile-task.tile--removed {
  background-image: none;
  background: transparent;
}

.tile-center {
  background-image: var(--tile-skin-finish);
}

/* Local move chrome — current-turn client only (SC-MOVE-11/12).
   Keep tile outlines under pieces so selection does not hide the tourist PNG. */
.tile--selected {
  outline: 3px solid #ffffff;
  outline-offset: -2px;
}

.tile--target {
  outline: 3px solid #f44336;
  outline-offset: -2px;
}

.tile--removed.tile--selected {
  /* Piece may stand on a hole with selection chrome; red `.tile--target` still allowed (SC-BOARD-12/15). */
  background: transparent;
}

/* Rescue — above sprite, then 20px down (SC-BOARD-71 / SC-MOVE-113). Peek/push retired. */
.rescue-affordance {
  position: absolute;
  z-index: 5;
  width: 36px;
  height: 36px;
  min-width: 36px;
  min-height: 36px;
  padding: 0;
  border: none;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  pointer-events: auto;
  background: transparent;
  left: calc(var(--pcol) * (var(--cell) + var(--gap)) + var(--cell) / 2);
  top: calc(var(--prow) * (var(--cell) + var(--gap)) - 8px);
  transform: translate(-50%, calc(-100% + 20px));
}

.rescue-affordance:hover,
.rescue-affordance:active {
  opacity: 0.85;
}

/* Revealed grille overlay — above piece, drop/rise (SC-BOARD-18/19 / SC-PIECE-27 / SC-BOARD-58). */
.grille-overlay {
  position: absolute;
  z-index: 3;
  width: var(--cell);
  height: var(--cell);
  left: calc(var(--pcol) * (var(--cell) + var(--gap)));
  top: calc(var(--prow) * (var(--cell) + var(--gap)));
  object-fit: contain;
  pointer-events: none;
  padding: 1px;
  box-sizing: border-box;
  filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.55)) drop-shadow(0 0 2px rgba(255, 255, 255, 0.4));
}

.grille-overlay--drop {
  animation: grille-drop var(--grille-anim-ms, 1000ms) ease-out both;
}

.grille-overlay--rise {
  animation: grille-rise var(--grille-anim-ms, 1000ms) ease-out both;
}

/* Catapult reveal — successful fade ~1500 ms; broken intact/hold/vanish (SC-BOARD-23/24/58). */
.catapult-overlay {
  position: absolute;
  z-index: 3;
  width: var(--cell);
  height: var(--cell);
  left: calc(var(--pcol) * (var(--cell) + var(--gap)));
  top: calc(var(--prow) * (var(--cell) + var(--gap)));
  object-fit: contain;
  pointer-events: none;
  padding: 1px;
  box-sizing: border-box;
  filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.55)) drop-shadow(0 0 2px rgba(255, 255, 255, 0.4));
}

.catapult-overlay--reveal {
  animation: catapult-reveal var(--catapult-anim-ms, 1500ms) ease-in-out both;
}

.catapult-overlay--intact,
.catapult-overlay--broken-hold {
  opacity: 1;
}

.catapult-overlay--vanish {
  animation: catapult-broken-vanish var(--catapult-broken-vanish-ms, 300ms) ease-out both;
}

@keyframes catapult-reveal {
  0% {
    opacity: 0;
  }
  40% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

@keyframes catapult-broken-vanish {
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}

@keyframes grille-drop {
  from {
    transform: translateY(-45%);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

@keyframes grille-rise {
  from {
    transform: translateY(0);
    opacity: 1;
  }
  to {
    transform: translateY(-50%);
    opacity: 0;
  }
}

.piece {
  /* Absolute offsets (D6): % in left/top resolve against the board, not the piece. */
  position: absolute;
  width: var(--cell);
  height: var(--cell);
  left: calc(var(--pcol) * (var(--cell) + var(--gap)));
  top: calc(var(--prow) * (var(--cell) + var(--gap)));
  pointer-events: none;
  z-index: 2;
  padding: 2px;
  box-sizing: border-box;
  transition:
    left 250ms ease-out,
    top 250ms ease-out;
}

.piece__img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  pointer-events: none;
}

/* Red TR grille remainingTurns (SC-BOARD-85); yellow carried board TL + strip TR (SC-PRESENCE-52 / SC-BOARD-95). */
.piece-badge {
  position: absolute;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
  text-align: center;
  color: #fff;
  pointer-events: none;
  z-index: 3;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
}

.piece-badge--grille {
  top: 0;
  right: 0;
  background: #c10015;
  /* Above grille overlay / strip chrome grille (SC-BOARD-85). */
  z-index: 4;
}

/*
 * Board grille badge is a tourist-board sibling after `.grille-overlay` (z-index 3)
 * so the digit stays readable above grille art (SC-BOARD-85).
 */
.piece-badge--board-overlay {
  z-index: 4;
  left: calc(var(--pcol) * (var(--cell) + var(--gap)) + var(--cell) - 20px);
  top: calc(var(--prow) * (var(--cell) + var(--gap)) + 2px);
  right: auto;
}

/* Correct-tour knowledge: board TL over scoring tourist (SC-GAMEON-06). */
.knowledge-onboarding-highlight.piece-badge--board-overlay {
  left: calc(var(--pcol) * (var(--cell) + var(--gap)));
  top: calc(var(--prow) * (var(--cell) + var(--gap)));
  right: auto;
}

.piece-badge--knowledge {
  top: 0;
  bottom: auto;
  background: #f2c037;
  color: #212121;
  z-index: 3;
}

/* Board piece: yellow carried top-left (SC-BOARD-95 / SC-PRESENCE-71). */
.piece .piece-badge--knowledge {
  left: 0;
  right: auto;
}

/* Own strip: yellow carried top-right (SC-PRESENCE-52). */
.my-tourist-slot .piece-badge--knowledge {
  right: 0;
  left: auto;
}

/* When grille + knowledge share strip TR, knowledge shifts left of grille digit. */
.my-tourist-slot .piece-badge--grille ~ .piece-badge--knowledge {
  right: 20px;
}

.knowledge-counter__icon {
  flex-shrink: 0;
  opacity: 0.95;
}

.piece--no-transition {
  transition: none;
}

.piece--disappearing {
  pointer-events: none;
  opacity: 0;
  /* D13 / SC-FINISH-01: ~550 ms slide then ~300 ms fade (delay = slide). */
  transition:
    left 550ms ease-out,
    top 550ms ease-out,
    opacity 300ms ease-out 550ms;
}

.piece--trapped {
  pointer-events: none;
  cursor: default;
}

.tourist-board--interactive .piece--own {
  pointer-events: auto;
  cursor: pointer;
}

.my-tourist-strip {
  display: flex;
  flex-direction: row;
  align-items: flex-end;
  flex-shrink: 0;
  pointer-events: auto;
}

/* Wide: row N,E,W,S; when own(96)+gap(12)+4×72+gaps won't fit (~420) → 2×2 (SC-PIECE-09/32). */
.my-tourist-slots {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 8px;
  padding: 0;
}

.my-tourist-slot {
  position: relative;
  width: 72px;
  height: 72px;
  border-radius: 8px;
  pointer-events: none;
  flex-shrink: 0;
}

.my-tourist-slots--interactive
  .my-tourist-slot:not(.my-tourist-slot--finished):not(.my-tourist-slot--trapped) {
  pointer-events: auto;
  cursor: pointer;
}

.my-tourist-slot--dimmed {
  opacity: 0.55;
}

.my-tourist-slot--selected {
  outline: 3px solid #ffffff;
  outline-offset: 2px;
}

.my-tourist-slot--returning {
  outline: 3px solid #ffffff;
  outline-offset: 2px;
}

.my-tourist-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  border-radius: 8px;
}

.my-tourist-finish-icon {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 18px;
  height: 18px;
  object-fit: contain;
  filter: drop-shadow(0 0 1px #fff);
  pointer-events: none;
  z-index: 2;
}

/* Return — above strip tourist, then 20px down (SC-FINISH-13; flag size unchanged). */
.return-affordance {
  position: absolute;
  z-index: 5;
  width: 36px;
  height: 36px;
  min-width: 36px;
  min-height: 36px;
  padding: 0;
  border: none;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  pointer-events: auto;
  background: transparent;
  left: 50%;
  top: -8px;
  transform: translate(-50%, calc(-100% + 20px));
}

.return-affordance:hover,
.return-affordance:active {
  opacity: 0.85;
}

.return-affordance--onboarding-only {
  pointer-events: none;
  cursor: default;
}

.my-tourist-chrome-grille {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
  z-index: 1;
  padding: 1px;
  box-sizing: border-box;
  filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.55)) drop-shadow(0 0 2px rgba(255, 255, 255, 0.4));
}

.my-tourist-chrome-grille--drop {
  animation: grille-drop var(--grille-anim-ms, 1000ms) ease-out both;
}

.my-tourist-chrome-grille--rise {
  animation: grille-rise var(--grille-anim-ms, 1000ms) ease-out both;
}

/*
 * Switch when a single row would force horizontal scroll as primary UX (SC-PIECE-32).
 * own 96 + gap 12 + 4×72 + 3×8 ≈ 420; ≤320/300 target is covered by this breakpoint.
 */
@container game-hud (max-width: 420px) {
  .my-tourist-slots {
    display: grid;
    grid-template-columns: repeat(2, 40px);
    grid-template-rows: repeat(2, 40px);
    gap: 4px;
  }

  .my-tourist-slot {
    width: 40px;
    height: 40px;
    border-radius: 6px;
  }

  .my-tourist-img {
    border-radius: 6px;
  }

  .my-tourist-finish-icon {
    top: 0;
    right: 0;
  }

  .return-affordance {
    width: 36px;
    height: 36px;
    min-width: 36px;
    min-height: 36px;
    top: -8px;
    transform: translate(-50%, calc(-100% + 20px));
  }
}
</style>
