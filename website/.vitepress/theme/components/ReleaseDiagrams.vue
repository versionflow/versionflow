<script setup lang="ts">
// Three release diagrams behind a switcher. Changesets are drawn as chips that
// feed the release they cause; merges and promotions are dashed links between
// lanes. A toggle shows the config that produces each diagram.
import { withBase } from 'vitepress';
import { computed, ref } from 'vue';
import {
  RELEASE_DIAGRAMS,
  type DiagramEvent,
  type ReleaseDiagram,
} from '../landing/release-diagrams';

type ChangesetEvent = Extract<DiagramEvent, { type: 'changeset' }>;
type JumpEvent = Extract<DiagramEvent, { type: 'jump' }>;

const LANE_GAP = 110;
const TOP = 80;

const activeId = ref<ReleaseDiagram['id']>('stable');
const showConfig = ref(true);

const diagram = computed(() => {
  const found = RELEASE_DIAGRAMS.find((d) => d.id === activeId.value);
  if (!found) throw new Error(`Unknown release diagram: ${activeId.value}`);
  return found;
});
const height = computed(
  () => TOP + (diagram.value.lanes.length - 1) * LANE_GAP + 60,
);

const y = (lane: number) => TOP + lane * LANE_GAP;
const delay = (step: number) => ({
  animationDelay: `${String(0.2 + step * 0.28)}s`,
});
// Version labels sit below the lane, clear of the chips above it.
const labelY = (lane: number) => y(lane) + 30;

// A chip sits above its lane and curves down into the release it causes.
const changesetPath = (e: ChangesetEvent) => {
  const laneY = y(e.lane);
  return `M${String(e.x)} ${String(laneY - 23)} C${String(e.x)} ${String(laneY - 4)}, ${String(e.to - 30)} ${String(laneY)}, ${String(e.to - 9)} ${String(laneY)}`;
};
// A jump leaves its release dot sideways, so it never crosses the version
// label under the dot, and lands on the target from above.
const jumpPath = (e: JumpEvent) => {
  const [l1, x1] = e.from;
  const [l2, x2] = e.to;
  const y1 = y(l1);
  const y2 = y(l2);
  const startX = x1 + 9;
  const bend = startX + (x2 - startX) * 0.6;
  return `M${String(startX)} ${String(y1)} C${String(bend)} ${String(y1)}, ${String(x2)} ${String(y1 + (y2 - y1) * 0.25)}, ${String(x2)} ${String(y2 - 9)}`;
};
const jumpLabel = (e: JumpEvent) => ({
  x: (e.from[1] + e.to[1]) / 2 + 8,
  y: (y(e.from[0]) + y(e.to[0])) / 2 + 4,
});
</script>

<template>
  <div class="release-diagrams">
    <div class="switch" role="group" aria-label="Release diagram">
      <button
        v-for="d in RELEASE_DIAGRAMS"
        :key="d.id"
        type="button"
        :aria-pressed="activeId === d.id"
        :class="{ on: activeId === d.id }"
        @click="activeId = d.id"
      >
        {{ d.name }}
      </button>
    </div>

    <div class="lp-card stage">
      <div class="stage-head">
        <p class="desc">{{ diagram.description }}</p>
        <label class="toggle">
          <input v-model="showConfig" type="checkbox" />
          Show config
        </label>
      </div>

      <div :class="['body', { 'with-config': showConfig }]">
        <div class="chart">
          <svg
            :key="activeId"
            :viewBox="`0 0 860 ${String(height)}`"
            role="img"
            :aria-label="`${diagram.name} release diagram`"
          >
            <g v-for="(lane, i) in diagram.lanes" :key="i">
              <line class="lane" x1="160" x2="840" :y1="y(i)" :y2="y(i)" />
              <text class="tag" x="0" :y="y(i) + 2">{{ lane.tag }}</text>
              <text class="sub" x="0" :y="y(i) + 20">{{ lane.sub }}</text>
            </g>

            <template v-for="(e, i) in diagram.events" :key="i">
              <g v-if="e.type === 'start'" class="ev" :style="delay(e.step)">
                <circle class="start" :cx="e.x" :cy="y(e.lane)" r="7" />
                <text class="ver muted" :x="e.x" :y="labelY(e.lane)">
                  {{ e.version }}
                </text>
              </g>
              <g
                v-else-if="e.type === 'changeset'"
                class="ev"
                :style="delay(e.step)"
              >
                <path class="link" :d="changesetPath(e)" />
                <rect
                  class="chip"
                  :x="e.x - 28"
                  :y="y(e.lane) - 45"
                  width="56"
                  height="22"
                  rx="11"
                />
                <text class="chip-t" :x="e.x" :y="y(e.lane) - 30">
                  {{ e.bump }}
                </text>
              </g>
              <g
                v-else-if="e.type === 'release'"
                class="ev pop"
                :style="delay(e.step)"
              >
                <circle
                  :class="['rel', { final: e.final }]"
                  :cx="e.x"
                  :cy="y(e.lane)"
                  :r="e.final ? 10 : 8"
                />
                <text class="ver" :x="e.x" :y="labelY(e.lane)">
                  {{ e.version }}
                </text>
              </g>
              <g v-else class="ev" :style="delay(e.step)">
                <path class="jump" :d="jumpPath(e)" />
                <text class="jump-t" :x="jumpLabel(e).x" :y="jumpLabel(e).y">
                  {{ e.label }}
                </text>
              </g>
            </template>
          </svg>
        </div>
        <pre
          v-if="showConfig"
          class="lp-code config"
        ><span class="c">// .versionflow/config.json</span>
{{ diagram.config }}</pre>
      </div>

      <div class="legend">
        <span><i class="lg-chip"></i>changeset</span>
        <span><i class="lg-rel"></i>release</span>
        <span><i class="lg-jump"></i>merge or promote</span>
      </div>
    </div>
    <p class="caption">
      Versions follow VersionFlow's
      <a :href="withBase('/concepts/version-bump-rules')">bump rules</a>.
    </p>
  </div>
</template>

<style scoped>
.switch {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 4px;
  border-radius: 24px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  margin-bottom: 16px;
}
.switch button {
  font: 600 14px var(--vp-font-family-base);
  color: var(--vp-c-text-2);
  background: transparent;
  border: 0;
  border-radius: 999px;
  padding: 8px 18px;
  cursor: pointer;
  transition:
    background-color 0.2s,
    color 0.2s;
}
.switch button.on {
  background: var(--vp-c-brand-3);
  color: var(--vp-button-brand-text);
}
.switch button:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}

.stage-head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 24px;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 8px;
}
.desc {
  margin: 0;
  color: var(--vp-c-text-2);
  font-size: 15px;
  line-height: 1.6;
  max-width: 70ch;
  min-height: 3.2em;
}
.toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--vp-c-text-2);
  cursor: pointer;
  white-space: nowrap;
}
.toggle input {
  accent-color: var(--vp-c-brand-3);
}

.body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
  align-items: center;
}
.body.with-config {
  grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
}
@media (max-width: 1060px) {
  .body.with-config {
    grid-template-columns: minmax(0, 1fr);
  }
}
/* The diagram keeps a readable size and scrolls inside its box on narrow screens. */
.chart {
  overflow-x: auto;
}
.chart svg {
  width: 100%;
  min-width: 620px;
  height: auto;
  display: block;
}
.config {
  font-size: 12px;
}

.lane {
  stroke: var(--vp-c-border);
  stroke-width: 2;
  stroke-dasharray: 2 6;
  stroke-linecap: round;
}
.tag {
  font: 700 15px var(--vp-font-family-mono);
  fill: var(--vp-c-brand-1);
}
.sub {
  font: 11px var(--vp-font-family-mono);
  fill: var(--vp-c-text-3);
}
.start {
  fill: var(--vp-c-bg);
  stroke: var(--vp-c-text-3);
  stroke-width: 2.5;
}
.rel {
  fill: var(--vp-c-bg);
  stroke: var(--vp-c-brand-2);
  stroke-width: 3;
}
.rel.final {
  fill: var(--vp-c-brand-2);
}
.ver {
  font: 600 12px var(--vp-font-family-mono);
  fill: var(--vp-c-text-1);
  text-anchor: middle;
}
.ver.muted {
  fill: var(--vp-c-text-3);
  font-weight: 400;
}
.chip {
  fill: var(--vp-c-brand-soft);
  stroke: var(--vp-c-brand-2);
  stroke-width: 1;
  stroke-opacity: 0.4;
}
.chip-t {
  font: 11px var(--vp-font-family-mono);
  fill: var(--vp-c-brand-1);
  text-anchor: middle;
}
.link {
  fill: none;
  stroke: var(--vp-c-brand-2);
  stroke-width: 1.5;
  opacity: 0.55;
}
.jump {
  fill: none;
  stroke: var(--vp-c-text-3);
  stroke-width: 2;
  stroke-dasharray: 5 5;
}
.jump-t {
  font: italic 11px var(--vp-font-family-base);
  fill: var(--vp-c-text-3);
}

/* Each animation runs from hidden to its natural, fully visible state. */
.ev {
  animation: rise 0.45s ease-out both;
}
.ev.pop circle {
  transform-box: fill-box;
  transform-origin: center;
  animation: pop 0.45s cubic-bezier(0.3, 1.6, 0.5, 1) both;
  animation-delay: inherit;
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes pop {
  from {
    transform: scale(0.2);
  }
  to {
    transform: scale(1);
  }
}
@media (prefers-reduced-motion: reduce) {
  .ev,
  .ev.pop circle {
    animation: none;
  }
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
  margin-top: 12px;
  font-size: 12px;
  color: var(--vp-c-text-3);
}
.legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.legend i {
  display: inline-block;
}
.lg-chip {
  width: 22px;
  height: 12px;
  border-radius: 6px;
  background: var(--vp-c-brand-soft);
  border: 1px solid var(--vp-c-brand-2);
}
.lg-rel {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2.5px solid var(--vp-c-brand-2);
}
.lg-jump {
  width: 22px;
  border-top: 2px dashed var(--vp-c-text-3);
}
.caption {
  font-size: 12px;
  color: var(--vp-c-text-3);
  margin: 8px 0 0;
}
.caption a {
  color: inherit;
  text-decoration: underline;
}
.caption a:hover {
  color: var(--vp-c-brand-1);
}
</style>
