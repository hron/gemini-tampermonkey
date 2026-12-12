import { toPageOptions } from '../lib/dom.js';

export const LAYOUT_SHORTCUTS_FEATURE_ID = 'layout-shortcuts';

const US_QWERTY_CODE_MAP = {
  KeyA: { unshifted: 'a', shifted: 'A', keyCode: 65 },
  KeyB: { unshifted: 'b', shifted: 'B', keyCode: 66 },
  KeyC: { unshifted: 'c', shifted: 'C', keyCode: 67 },
  KeyD: { unshifted: 'd', shifted: 'D', keyCode: 68 },
  KeyE: { unshifted: 'e', shifted: 'E', keyCode: 69 },
  KeyF: { unshifted: 'f', shifted: 'F', keyCode: 70 },
  KeyG: { unshifted: 'g', shifted: 'G', keyCode: 71 },
  KeyH: { unshifted: 'h', shifted: 'H', keyCode: 72 },
  KeyI: { unshifted: 'i', shifted: 'I', keyCode: 73 },
  KeyJ: { unshifted: 'j', shifted: 'J', keyCode: 74 },
  KeyK: { unshifted: 'k', shifted: 'K', keyCode: 75 },
  KeyL: { unshifted: 'l', shifted: 'L', keyCode: 76 },
  KeyM: { unshifted: 'm', shifted: 'M', keyCode: 77 },
  KeyN: { unshifted: 'n', shifted: 'N', keyCode: 78 },
  KeyO: { unshifted: 'o', shifted: 'O', keyCode: 79 },
  KeyP: { unshifted: 'p', shifted: 'P', keyCode: 80 },
  KeyQ: { unshifted: 'q', shifted: 'Q', keyCode: 81 },
  KeyR: { unshifted: 'r', shifted: 'R', keyCode: 82 },
  KeyS: { unshifted: 's', shifted: 'S', keyCode: 83 },
  KeyT: { unshifted: 't', shifted: 'T', keyCode: 84 },
  KeyU: { unshifted: 'u', shifted: 'U', keyCode: 85 },
  KeyV: { unshifted: 'v', shifted: 'V', keyCode: 86 },
  KeyW: { unshifted: 'w', shifted: 'W', keyCode: 87 },
  KeyX: { unshifted: 'x', shifted: 'X', keyCode: 88 },
  KeyY: { unshifted: 'y', shifted: 'Y', keyCode: 89 },
  KeyZ: { unshifted: 'z', shifted: 'Z', keyCode: 90 },
  Digit0: { unshifted: '0', shifted: ')', keyCode: 48 },
  Digit1: { unshifted: '1', shifted: '!', keyCode: 49 },
  Digit2: { unshifted: '2', shifted: '@', keyCode: 50 },
  Digit3: { unshifted: '3', shifted: '#', keyCode: 51 },
  Digit4: { unshifted: '4', shifted: '$', keyCode: 52 },
  Digit5: { unshifted: '5', shifted: '%', keyCode: 53 },
  Digit6: { unshifted: '6', shifted: '^', keyCode: 54 },
  Digit7: { unshifted: '7', shifted: '&', keyCode: 55 },
  Digit8: { unshifted: '8', shifted: '*', keyCode: 56 },
  Digit9: { unshifted: '9', shifted: '(', keyCode: 57 },
  Backquote: { unshifted: '`', shifted: '~', keyCode: 192 },
  Minus: { unshifted: '-', shifted: '_', keyCode: 189 },
  Equal: { unshifted: '=', shifted: '+', keyCode: 187 },
  BracketLeft: { unshifted: '[', shifted: '{', keyCode: 219 },
  BracketRight: { unshifted: ']', shifted: '}', keyCode: 221 },
  Backslash: { unshifted: '\\', shifted: '|', keyCode: 220 },
  Semicolon: { unshifted: ';', shifted: ':', keyCode: 186 },
  Quote: { unshifted: "'", shifted: '"', keyCode: 222 },
  Comma: { unshifted: ',', shifted: '<', keyCode: 188 },
  Period: { unshifted: '.', shifted: '>', keyCode: 190 },
  Slash: { unshifted: '/', shifted: '?', keyCode: 191 },
};

function isAsciiPrintableChar(key) {
  if (key.length !== 1) return false;
  const code = key.charCodeAt(0);
  return code >= 0x20 && code <= 0x7e;
}

function shouldNormalizeKeyForCode(key, code, shiftKey) {
  if (key === 'Unidentified' || key === 'Dead') return true;
  // On Russian/Cyrillic JCUKEN layouts, physical Slash produces '.' (unshifted) or ',' (shifted).
  if (code === 'Slash' && ((!shiftKey && key === '.') || (shiftKey && key === ','))) {
    return true;
  }
  if (isAsciiPrintableChar(key)) return false;
  return Array.from(key).length === 1;
}

export function getNormalizedShortcutKey(event) {
  if (!event || event.defaultPrevented) return null;
  if (!event.ctrlKey && !event.metaKey) return null;
  if (event.isComposing || event.keyCode === 229) return null;
  if (typeof event.getModifierState === 'function' && event.getModifierState('AltGraph')) {
    return null;
  }

  const code = typeof event.code === 'string' ? event.code : '';
  const mapping = US_QWERTY_CODE_MAP[code];
  if (!mapping) return null;

  const key = typeof event.key === 'string' ? event.key : '';
  if (!shouldNormalizeKeyForCode(key, code, Boolean(event.shiftKey))) {
    return null;
  }

  return {
    key: event.shiftKey ? mapping.shifted : mapping.unshifted,
    code,
    keyCode: mapping.keyCode,
  };
}

function resolveShortcutDispatchTarget(event, doc) {
  const view = doc?.defaultView || null;
  let pathTarget = null;
  if (typeof event.composedPath === 'function') {
    try {
      pathTarget = event.composedPath()[0] || null;
    } catch {
      pathTarget = null;
    }
  }
  const rawTarget = pathTarget || event.target;
  if (
    rawTarget &&
    rawTarget !== view &&
    rawTarget.isConnected !== false &&
    typeof rawTarget.dispatchEvent === 'function'
  ) {
    return rawTarget;
  }
  if (
    doc?.activeElement &&
    doc.activeElement.isConnected !== false &&
    typeof doc.activeElement.dispatchEvent === 'function'
  ) {
    return doc.activeElement;
  }
  if (doc?.body && typeof doc.body.dispatchEvent === 'function') {
    return doc.body;
  }
  if (doc && typeof doc.dispatchEvent === 'function') {
    return doc;
  }
  return view;
}

function createNormalizedKeyboardEvent(event, normalized, doc) {
  const view = doc?.defaultView || null;
  const KeyboardEventCtor =
    (view && typeof view.KeyboardEvent === 'function' ? view.KeyboardEvent : null) ||
    (typeof KeyboardEvent === 'function' ? KeyboardEvent : null);
  if (!KeyboardEventCtor) return null;

  const init = {
    key: normalized.key,
    code: normalized.code,
    keyCode: normalized.keyCode,
    which: normalized.keyCode,
    location: typeof event.location === 'number' ? event.location : 0,
    ctrlKey: Boolean(event.ctrlKey),
    shiftKey: Boolean(event.shiftKey),
    altKey: Boolean(event.altKey),
    metaKey: Boolean(event.metaKey),
    repeat: Boolean(event.repeat),
    isComposing: false,
    bubbles: true,
    cancelable: true,
    composed: true,
  };

  try {
    return new KeyboardEventCtor('keydown', toPageOptions(init, doc));
  } catch {
    return new KeyboardEventCtor('keydown', init);
  }
}

/**
 * Normalizes Ctrl / Meta keyboard shortcuts pressed under non-Latin keyboard
 * layouts (such as Russian JCUKEN, where Ctrl+Shift+O emits key "Щ" and Ctrl+K
 * emits key "л") by re-dispatching a synthetic Latin KeyboardEvent based on
 * the physical `event.code`.
 *
 * The original event is cancelled only if a page listener calls
 * `preventDefault()` on the normalized event, so unhandled native browser
 * shortcuts (Ctrl+C, Ctrl+V, Ctrl+A, Ctrl+Z, Ctrl+F, etc.) continue to work
 * natively.
 */
export function createLayoutShortcutsFeature({ doc = document } = {}) {
  const view = doc.defaultView || null;
  const keyTarget = view || doc;
  const synthesizedEvents = new WeakSet();
  let isRedispatching = false;

  function handleKeyDown(event) {
    if (isRedispatching || !event || synthesizedEvents.has(event)) return;

    const normalized = getNormalizedShortcutKey(event);
    if (!normalized) return;

    const dispatchTarget = resolveShortcutDispatchTarget(event, doc);
    if (!dispatchTarget || typeof dispatchTarget.dispatchEvent !== 'function') return;

    const syntheticEvent = createNormalizedKeyboardEvent(event, normalized, doc);
    if (!syntheticEvent) return;

    synthesizedEvents.add(syntheticEvent);
    let dispatchResult = true;
    isRedispatching = true;
    try {
      dispatchResult = dispatchTarget.dispatchEvent(syntheticEvent);
    } finally {
      isRedispatching = false;
    }

    if (dispatchResult === false || syntheticEvent.defaultPrevented) {
      event.preventDefault();
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === 'function') {
        event.stopImmediatePropagation();
      }
    }
  }

  function init() {
    keyTarget.addEventListener('keydown', handleKeyDown, true);
  }

  function destroy() {
    keyTarget.removeEventListener('keydown', handleKeyDown, true);
  }

  return {
    id: LAYOUT_SHORTCUTS_FEATURE_ID,
    init,
    destroy,
  };
}
