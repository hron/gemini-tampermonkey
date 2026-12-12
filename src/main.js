import { createCitationChipsFeature } from './features/citation-chips.js';
import { createDictationFeature } from './features/dictation.js';
import { createLayoutShortcutsFeature } from './features/layout-shortcuts.js';
import { createPageScrollFeature } from './features/page-scroll.js';
import { createSearchDialogFeature } from './features/search-dialog.js';
import { createSidebarToggleFeature } from './features/sidebar-toggle.js';
import { createSkipToPreviousPromptFeature } from './features/skip-to-previous-prompt.js';

export function bootstrapGeminiShortcuts(doc = document) {
  const features = [
    createSkipToPreviousPromptFeature({ doc, observe: true }),
    createPageScrollFeature({ doc }),
    createSearchDialogFeature({ doc, observe: true }),
    createSidebarToggleFeature({ doc }),
    createDictationFeature({ doc }),
    createCitationChipsFeature({ doc }),
    createLayoutShortcutsFeature({ doc }),
  ];

  for (const feature of features) {
    feature.init();
  }

  return {
    features,
    destroy() {
      for (const feature of features) {
        feature.destroy();
      }
    },
  };
}

if (typeof document !== 'undefined') {
  bootstrapGeminiShortcuts(document);
}
