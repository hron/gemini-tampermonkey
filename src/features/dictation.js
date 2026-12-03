import {
  findVisibleClickableButton,
  isCtrlLetterShortcut,
  isNodeInOverlay,
} from '../lib/dom.js';

export const DICTATION_FEATURE_ID = 'dictation';

export const DICTATION_BUTTON_SELECTORS = [
  // Live Gemini Angular <speech-dictation-mic-button> component
  'speech-dictation-mic-button button',
  '[data-node-type="speech_dictation_mic_button"] button',
  'gem-icon-button.speech_dictation_mic_button button',
  '.speech_dictation_mic_button button',
  '.speech-dictation-mic-button button',
  '.gem-mic-button-wrapper button',
  '.mic-button-container button',
  // Legacy / direct button variants
  'button.speech_dictation_mic_button',
  'button[data-node-type="speech_dictation_mic_button"]',
  'button[data-test-id="speech-dictation-mic-button"]',
  'button[data-test-id="mic-button"]',
  // ARIA label fallbacks (live Gemini uses e.g. "Dictate (^⇧D)")
  'button[aria-label^="Dictate"]',
  'button[aria-label="Microphone"]',
  'button[aria-label="Use microphone"]',
  'button[aria-label="Start dictation"]',
  'button[aria-label="Stop dictation"]',
  'button[aria-label="Stop recording"]',
];

export function findDictationButton(doc = document) {
  return findVisibleClickableButton(DICTATION_BUTTON_SELECTORS, doc);
}

export function isDictationShortcut(event) {
  return isCtrlLetterShortcut(event, 'm', 'KeyM');
}

export function createDictationFeature({ doc = document } = {}) {
  const view = doc.defaultView || null;
  const keyTarget = view || doc;

  function handleKeyDown(event) {
    if (!isDictationShortcut(event)) return;
    if (isNodeInOverlay(doc.activeElement) || isNodeInOverlay(event.target)) {
      return;
    }

    const dictationButton = findDictationButton(doc);
    if (!dictationButton) return;

    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === 'function') {
      event.stopImmediatePropagation();
    }

    if (!event.repeat) {
      dictationButton.click();
    }
  }

  function init() {
    keyTarget.addEventListener('keydown', handleKeyDown, true);
  }

  function destroy() {
    keyTarget.removeEventListener('keydown', handleKeyDown, true);
  }

  return {
    id: DICTATION_FEATURE_ID,
    init,
    destroy,
  };
}
