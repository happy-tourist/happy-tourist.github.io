<template>
  <div class="knowledge-standings" data-test-id="knowledge-standings-table">
    <div
      v-for="(seat, index) in standings"
      :key="seat.sessionId"
      class="knowledge-standings__row"
      :data-test-id="`knowledge-standings-row-${seat.sessionId}`"
      :data-place="String(index + 1)"
      :data-session-id="seat.sessionId"
    >
      <span class="knowledge-standings__place">{{ index + 1 }}</span>
      <div class="knowledge-standings__identity">
        <img class="knowledge-standings__avatar" :src="touristSrc(seat.touristId)" alt="" />
        <span
          v-if="seat.isBot"
          class="knowledge-standings__ai text-caption text-muted"
          data-test-id="standings-ai-caption"
        >
          {{ $t('game.presenceAi') }}
        </span>
      </div>
      <div class="knowledge-standings__delivered" :aria-label="$t('game.knowledgeCounterAria')">
        <q-icon
          name="lightbulb"
          size="16px"
          class="knowledge-standings__icon"
          aria-hidden="true"
        />
        <span class="knowledge-standings__value">{{ seat.deliveredKnowledge ?? 0 }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

import tourist1 from '@/assets/tourists/tourist1.png';
import tourist2 from '@/assets/tourists/tourist2.png';
import tourist3 from '@/assets/tourists/tourist3.png';
import tourist4 from '@/assets/tourists/tourist4.png';
import { useGameStore } from '@/stores/game';

const TOURIST_SRC: Record<number, string> = {
  1: tourist1,
  2: tourist2,
  3: tourist3,
  4: tourist4,
};

const game = useGameStore();

/** Live-ordered public standings (D2 / D5). */
const standings = computed(() => game.knowledgeStandings ?? []);

function touristSrc(touristId: number): string {
  return TOURIST_SRC[touristId] ?? tourist1;
}
</script>

<style scoped>
.knowledge-standings {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 240px;
}

.knowledge-standings__row {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 12px;
}

.knowledge-standings__place {
  flex: 0 0 1.5rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.knowledge-standings__identity {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  flex: 0 0 auto;
}

.knowledge-standings__avatar {
  width: 40px;
  height: 40px;
  object-fit: contain;
  display: block;
}

.knowledge-standings__ai {
  line-height: 1.1;
}

.knowledge-standings__delivered {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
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

.knowledge-standings__icon {
  flex-shrink: 0;
  opacity: 0.95;
}

body.body--dark .knowledge-standings__delivered {
  background: rgba(255, 255, 255, 0.14);
}
</style>
