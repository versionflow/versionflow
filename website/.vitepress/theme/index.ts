import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';
import CopyOrDownloadAsMarkdownButtons from 'vitepress-plugin-llms/vitepress-components/CopyOrDownloadAsMarkdownButtons.vue';
import LandingPage from './components/LandingPage.vue';
import PromptBlock from './components/PromptBlock.vue';
import '@fontsource-variable/figtree';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './tidewater.css';
import './landing.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component(
      'CopyOrDownloadAsMarkdownButtons',
      CopyOrDownloadAsMarkdownButtons,
    );
    app.component('LandingPage', LandingPage);
    app.component('PromptBlock', PromptBlock);
  },
} satisfies Theme;
