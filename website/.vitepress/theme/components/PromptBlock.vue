<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { buildOpenInUrl, type OpenInTarget } from '../prompt/open-in-url';

const props = withDefaults(
  defineProps<{
    title?: string;
    actions?: OpenInTarget[];
    textEncoded: string;
  }>(),
  { title: 'Prompt', actions: () => [] },
);

const COLLAPSE_LINES = 5;
const LABELS: Record<OpenInTarget, string> = {
  claude: 'Claude',
  chatgpt: 'ChatGPT',
  cursor: 'Cursor',
};

const text = computed(() => decodeURIComponent(props.textEncoded));
const expanded = ref(false);
const copied = ref(false);
const menuOpen = ref(false);
const root = ref<HTMLElement | null>(null);
const preEl = ref<HTMLElement | null>(null);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

const collapsible = computed(
  () => text.value.split('\n').length > COLLAPSE_LINES,
);
const collapsed = computed(() => collapsible.value && !expanded.value);

const links = computed(() =>
  props.actions.flatMap((target) => {
    const href = buildOpenInUrl(target, text.value);
    return href === null ? [] : [{ target, href, label: LABELS[target] }];
  }),
);
const primary = computed(() => links.value[0]);
const rest = computed(() => links.value.slice(1));

onMounted(() => {
  document.addEventListener('click', onDocumentClick);
});
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick);
  clearTimeout(copiedTimer);
});

function onDocumentClick(event: MouseEvent) {
  if (menuOpen.value && !root.value?.contains(event.target as Node)) {
    menuOpen.value = false;
  }
}

function selectText() {
  const el = preEl.value;
  if (!el) return;
  expanded.value = true;
  const range = document.createRange();
  range.selectNodeContents(el);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

async function copy() {
  try {
    await navigator.clipboard.writeText(text.value);
    copied.value = true;
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => {
      copied.value = false;
    }, 2000);
  } catch {
    selectText();
  }
}
</script>

<template>
  <div ref="root" class="prompt-block" @keydown.esc="menuOpen = false">
    <div class="prompt-header">
      <span class="prompt-title">{{ title }}</span>
      <div class="prompt-actions">
        <button type="button" class="prompt-btn" @click="copy">
          {{ copied ? 'Copied' : 'Copy prompt' }}
        </button>
        <div v-if="primary" class="prompt-split">
          <a
            class="prompt-btn prompt-btn-brand"
            :href="primary.href"
            target="_blank"
            rel="noopener noreferrer"
            >Open in {{ primary.label }}</a
          >
          <template v-if="rest.length > 0">
            <button
              type="button"
              class="prompt-btn prompt-btn-brand prompt-caret"
              aria-haspopup="true"
              :aria-expanded="menuOpen"
              aria-label="More places to open this prompt"
              @click="menuOpen = !menuOpen"
            >
              &#9662;
            </button>
            <ul v-if="menuOpen" class="prompt-menu">
              <li v-for="item in rest" :key="item.target">
                <a
                  :href="item.href"
                  target="_blank"
                  rel="noopener noreferrer"
                  @click="menuOpen = false"
                  >Open in {{ item.label }}</a
                >
              </li>
            </ul>
          </template>
        </div>
      </div>
    </div>
    <pre
      ref="preEl"
      class="prompt-text"
      :class="{ collapsed }"
      tabindex="0"
    ><code>{{ text }}</code></pre>
    <button
      v-if="collapsible"
      type="button"
      class="prompt-toggle"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      {{ expanded ? 'Hide full prompt' : 'Show full prompt' }}
    </button>
  </div>
</template>

<style scoped>
.prompt-block {
  margin: 16px 0;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  background: var(--vp-c-bg-alt);
  overflow: visible;
}
.prompt-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--vp-c-divider);
}
.prompt-title {
  font-weight: 600;
  color: var(--vp-c-text-1);
}
.prompt-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
.prompt-split {
  position: relative;
  display: inline-flex;
}
.prompt-btn {
  display: inline-flex;
  align-items: center;
  padding: 4px 12px;
  font: inherit;
  font-size: 14px;
  line-height: 1.6;
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-border);
  border-radius: 8px;
  cursor: pointer;
  text-decoration: none;
}
.prompt-btn:hover {
  border-color: var(--vp-c-brand-1);
}
.prompt-btn-brand {
  color: var(--vp-button-brand-text);
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
}
.prompt-btn-brand:hover {
  background: var(--vp-c-brand-2);
  border-color: var(--vp-c-brand-2);
}
.prompt-split > .prompt-btn:first-child:not(:last-child) {
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}
.prompt-caret {
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
  border-left-color: var(--vp-button-brand-text);
  padding: 4px 8px;
}
.prompt-menu {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 10;
  min-width: 100%;
  margin: 0;
  padding: 4px;
  list-style: none;
  white-space: nowrap;
  background: var(--vp-c-bg-elv);
  border: 1px solid var(--vp-c-border);
  border-radius: 8px;
  box-shadow: var(--vp-shadow-2);
}
.prompt-menu li {
  margin: 0;
}
.prompt-menu a {
  display: block;
  padding: 6px 10px;
  color: var(--vp-c-text-1);
  border-radius: 6px;
  text-decoration: none;
}
.prompt-menu a:hover {
  background: var(--vp-c-brand-soft);
}
.prompt-text {
  margin: 0;
  padding: 12px 14px;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  line-height: 1.6;
  color: var(--vp-c-text-1);
}
.prompt-text.collapsed {
  max-height: calc(5 * 1.6em + 24px);
  overflow: hidden;
}
.prompt-toggle {
  display: block;
  width: 100%;
  padding: 8px;
  font: inherit;
  font-size: 14px;
  color: var(--vp-c-brand-1);
  background: transparent;
  border: 0;
  border-top: 1px solid var(--vp-c-divider);
  border-radius: 0 0 12px 12px;
  cursor: pointer;
}
.prompt-toggle:hover {
  background: var(--vp-c-brand-soft);
}
.prompt-btn:focus-visible,
.prompt-toggle:focus-visible,
.prompt-menu a:focus-visible,
.prompt-text:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}
</style>
