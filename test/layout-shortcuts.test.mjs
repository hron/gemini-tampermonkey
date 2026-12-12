import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  LAYOUT_SHORTCUTS_FEATURE_ID,
  createLayoutShortcutsFeature,
  getNormalizedShortcutKey,
} from '../src/features/layout-shortcuts.js';
import { createDictationFeature } from '../src/features/dictation.js';
import { createSidebarToggleFeature } from '../src/features/sidebar-toggle.js';

function createFakeKeyboardEventClass() {
  return class FakeKeyboardEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.key = init.key ?? '';
      this.code = init.code ?? '';
      this.keyCode = init.keyCode ?? 0;
      this.which = init.which ?? init.keyCode ?? 0;
      this.location = init.location ?? 0;
      this.ctrlKey = Boolean(init.ctrlKey);
      this.shiftKey = Boolean(init.shiftKey);
      this.altKey = Boolean(init.altKey);
      this.metaKey = Boolean(init.metaKey);
      this.repeat = Boolean(init.repeat);
      this.isComposing = Boolean(init.isComposing);
      this.bubbles = Boolean(init.bubbles);
      this.cancelable = Boolean(init.cancelable);
      this.composed = Boolean(init.composed);
      this.isTrusted = init.isTrusted ?? false;
      this.target = init.target ?? null;
      this.defaultPrevented = false;
      this.propagationStopped = false;
      this.immediatePropagationStopped = false;
      this._modifierState = init.getModifierState || (() => false);
    }

    getModifierState(mod) {
      return Boolean(this._modifierState(mod));
    }

    preventDefault() {
      if (this.cancelable !== false) {
        this.defaultPrevented = true;
      }
    }

    stopPropagation() {
      this.propagationStopped = true;
    }

    stopImmediatePropagation() {
      this.propagationStopped = true;
      this.immediatePropagationStopped = true;
    }
  };
}

function createFakeEvent(type, props = {}) {
  const FakeKeyboardEvent = createFakeKeyboardEventClass();
  return new FakeKeyboardEvent(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
    isTrusted: true,
    ...props,
  });
}

function createFakeEnv() {
  const FakeKeyboardEvent = createFakeKeyboardEventClass();

  function makeEventTarget(name, parent = null) {
    const captureListeners = new Map();
    const bubbleListeners = new Map();
    return {
      name,
      parentElement: parent,
      isConnected: true,
      addEventListener(type, fn, options) {
        const capture = Boolean(options?.capture ?? options);
        const map = capture ? captureListeners : bubbleListeners;
        if (!map.has(type)) map.set(type, []);
        map.get(type).push(fn);
      },
      removeEventListener(type, fn, options) {
        const capture = Boolean(options?.capture ?? options);
        const map = capture ? captureListeners : bubbleListeners;
        if (!map.has(type)) return;
        map.set(
          type,
          map.get(type).filter((entry) => entry !== fn),
        );
      },
      _getListeners(type, capture) {
        const map = capture ? captureListeners : bubbleListeners;
        return [...(map.get(type) ?? [])];
      },
      closest() {
        return null;
      },
    };
  }

  const win = makeEventTarget('window');
  const doc = makeEventTarget('document');
  const body = makeEventTarget('body');
  const input = makeEventTarget('ql-editor', body);

  win.KeyboardEvent = FakeKeyboardEvent;
  doc.defaultView = win;
  doc.body = body;
  doc.activeElement = input;

  function dispatchAlongPath(target, event) {
    event.target = target;
    let chain;
    if (target === win) {
      chain = [win];
    } else if (target === doc) {
      chain = [win, doc];
    } else if (target === body) {
      chain = [win, doc, body];
    } else {
      chain = [win, doc, body, target];
    }

    // Capture phase (outermost -> target)
    for (const node of chain) {
      if (event.propagationStopped) break;
      for (const fn of node._getListeners(event.type, true)) {
        fn(event);
        if (event.immediatePropagationStopped) break;
      }
    }

    // Bubble phase (target -> outermost)
    if (event.bubbles && !event.propagationStopped) {
      for (let i = chain.length - 1; i >= 0; i -= 1) {
        if (event.propagationStopped) break;
        const node = chain[i];
        for (const fn of node._getListeners(event.type, false)) {
          fn(event);
          if (event.immediatePropagationStopped) break;
        }
      }
    }

    return !event.defaultPrevented;
  }

  for (const node of [win, doc, body, input]) {
    node.dispatchEvent = (event) => dispatchAlongPath(node, event);
  }

  return { win, doc, body, input, FakeKeyboardEvent };
}

describe('getNormalizedShortcutKey', () => {
  it('maps Russian Cyrillic letter shortcuts to their US QWERTY equivalents', () => {
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: 'Щ', code: 'KeyO' }),
      ),
      { key: 'O', code: 'KeyO', keyCode: 79 },
    );
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, key: 'л', code: 'KeyK' }),
      ),
      { key: 'k', code: 'KeyK', keyCode: 75 },
    );
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: 'Ы', code: 'KeyS' }),
      ),
      { key: 'S', code: 'KeyS', keyCode: 83 },
    );
    // Cyrillic 'С' (U+0421), visually identical to Latin 'C'
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: '\u0421', code: 'KeyC' }),
      ),
      { key: 'C', code: 'KeyC', keyCode: 67 },
    );
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: 'В', code: 'KeyD' }),
      ),
      { key: 'D', code: 'KeyD', keyCode: 68 },
    );
    // macOS Cmd+Shift+O on Russian layout
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { metaKey: true, shiftKey: true, key: 'Щ', code: 'KeyO' }),
      ),
      { key: 'O', code: 'KeyO', keyCode: 79 },
    );
    // CapsLock active on Russian layout still normalizes case according to shiftKey
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: 'щ', code: 'KeyO' }),
      ),
      { key: 'O', code: 'KeyO', keyCode: 79 },
    );
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, shiftKey: false, key: 'Л', code: 'KeyK' }),
      ),
      { key: 'k', code: 'KeyK', keyCode: 75 },
    );
  });

  it('maps Russian punctuation, digit, Slash, other non-Latin scripts, and Unidentified keys', () => {
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: 'Ж', code: 'Semicolon' }),
      ),
      { key: ':', code: 'Semicolon', keyCode: 186 },
    );
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, key: 'ж', code: 'Semicolon' }),
      ),
      { key: ';', code: 'Semicolon', keyCode: 186 },
    );
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: 'Б', code: 'Comma' }),
      ),
      { key: '<', code: 'Comma', keyCode: 188 },
    );
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: 'Ю', code: 'Period' }),
      ),
      { key: '>', code: 'Period', keyCode: 190 },
    );
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, altKey: true, key: 'х', code: 'BracketLeft' }),
      ),
      { key: '[', code: 'BracketLeft', keyCode: 219 },
    );
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, key: 'ё', code: 'Backquote' }),
      ),
      { key: '`', code: 'Backquote', keyCode: 192 },
    );
    // Russian Slash key produces '.' unshifted and ',' shifted
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, key: '.', code: 'Slash' }),
      ),
      { key: '/', code: 'Slash', keyCode: 191 },
    );
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: ',', code: 'Slash' }),
      ),
      { key: '?', code: 'Slash', keyCode: 191 },
    );
    // Russian Shift+3 ('№')
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: '№', code: 'Digit3' }),
      ),
      { key: '#', code: 'Digit3', keyCode: 51 },
    );
    // Greek & Hebrew & Unidentified
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: '\u039F', code: 'KeyO' }),
      ),
      { key: 'O', code: 'KeyO', keyCode: 79 },
    );
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, key: 'ל', code: 'KeyK' }),
      ),
      { key: 'k', code: 'KeyK', keyCode: 75 },
    );
    assert.deepEqual(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: 'Unidentified', code: 'KeyO' }),
      ),
      { key: 'O', code: 'KeyO', keyCode: 79 },
    );
  });

  it('ignores plain typing, English keys, alternate Latin layouts, Alt-only, IME, AltGraph, and non-character keys', () => {
    // Plain typing & Shift typing & Alt-only (macOS Option special chars)
    assert.equal(getNormalizedShortcutKey(createFakeEvent('keydown', { key: 'щ', code: 'KeyO' })), null);
    assert.equal(getNormalizedShortcutKey(createFakeEvent('keydown', { shiftKey: true, key: 'Щ', code: 'KeyO' })), null);
    assert.equal(getNormalizedShortcutKey(createFakeEvent('keydown', { altKey: true, key: 'щ', code: 'KeyO' })), null);

    // Already-English ASCII shortcuts
    assert.equal(
      getNormalizedShortcutKey(createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: 'O', code: 'KeyO' })),
      null,
    );
    assert.equal(
      getNormalizedShortcutKey(createFakeEvent('keydown', { ctrlKey: true, key: 'k', code: 'KeyK' })),
      null,
    );
    assert.equal(
      getNormalizedShortcutKey(createFakeEvent('keydown', { ctrlKey: true, key: '/', code: 'Slash' })),
      null,
    );

    // Alternate Latin layouts (Dvorak, AZERTY, QWERTZ) must not be remapped
    assert.equal(
      getNormalizedShortcutKey(createFakeEvent('keydown', { ctrlKey: true, key: 'r', code: 'KeyO' })),
      null,
    );
    assert.equal(
      getNormalizedShortcutKey(createFakeEvent('keydown', { ctrlKey: true, key: 'a', code: 'KeyQ' })),
      null,
    );
    assert.equal(
      getNormalizedShortcutKey(createFakeEvent('keydown', { ctrlKey: true, key: '-', code: 'Slash' })),
      null,
    );

    // Non-character keys & unknown codes
    assert.equal(
      getNormalizedShortcutKey(createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: 'Backspace', code: 'Backspace' })),
      null,
    );
    assert.equal(
      getNormalizedShortcutKey(createFakeEvent('keydown', { ctrlKey: true, key: 'Щ', code: '' })),
      null,
    );

    // IME, AltGraph, defaultPrevented
    assert.equal(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: 'Щ', code: 'KeyO', isComposing: true }),
      ),
      null,
    );
    assert.equal(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: 'Щ', code: 'KeyO', keyCode: 229 }),
      ),
      null,
    );
    assert.equal(
      getNormalizedShortcutKey(
        createFakeEvent('keydown', {
          ctrlKey: true,
          altKey: true,
          key: 'щ',
          code: 'KeyO',
          getModifierState: (mod) => mod === 'AltGraph',
        }),
      ),
      null,
    );
    const prevented = createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: 'Щ', code: 'KeyO' });
    prevented.preventDefault();
    assert.equal(getNormalizedShortcutKey(prevented), null);
  });
});

describe('layout-shortcuts feature', () => {
  it('re-dispatches a normalized Latin KeyboardEvent and cancels original event when page handles it', () => {
    const env = createFakeEnv();
    const feature = createLayoutShortcutsFeature({ doc: env.doc });
    assert.equal(feature.id, LAYOUT_SHORTCUTS_FEATURE_ID);
    feature.init();

    const received = [];
    env.doc.addEventListener('keydown', (ev) => {
      received.push({
        key: ev.key,
        code: ev.code,
        keyCode: ev.keyCode,
        which: ev.which,
        ctrlKey: ev.ctrlKey,
        shiftKey: ev.shiftKey,
        target: ev.target,
      });
      if (ev.ctrlKey && ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === 'o') {
        ev.preventDefault();
      }
    });

    const original = createFakeEvent('keydown', {
      ctrlKey: true,
      shiftKey: true,
      key: 'Щ',
      code: 'KeyO',
    });
    env.input.dispatchEvent(original);

    assert.equal(received.length, 1, 'page listener must receive only the normalized event, not the original');
    assert.deepEqual(received[0], {
      key: 'O',
      code: 'KeyO',
      keyCode: 79,
      which: 79,
      ctrlKey: true,
      shiftKey: true,
      target: env.input,
    });
    assert.equal(original.defaultPrevented, true, 'original event must be defaultPrevented when normalized shortcut was handled');
    assert.equal(original.propagationStopped, true);
    assert.equal(original.immediatePropagationStopped, true);

    feature.destroy();
  });

  it('preserves original event when no page listener handles the shortcut (e.g. native Ctrl+C / Ctrl+V)', () => {
    const env = createFakeEnv();
    const feature = createLayoutShortcutsFeature({ doc: env.doc });
    feature.init();

    const seenKeys = [];
    env.doc.addEventListener('keydown', (ev) => {
      seenKeys.push(ev.key);
      // Do not call preventDefault — mimics unhandled browser shortcut like Ctrl+C
    });

    const original = createFakeEvent('keydown', {
      ctrlKey: true,
      key: 'с',
      code: 'KeyC',
    });
    env.input.dispatchEvent(original);

    assert.deepEqual(seenKeys, ['c', 'с']);
    assert.equal(original.defaultPrevented, false, 'browser native Ctrl+C must not be prevented');
    assert.equal(original.propagationStopped, false);

    feature.destroy();
  });

  it('falls back to activeElement/body/doc when event.target is window so document listeners still receive it', () => {
    const env = createFakeEnv();
    const feature = createLayoutShortcutsFeature({ doc: env.doc });
    feature.init();

    let handled = false;
    env.doc.addEventListener('keydown', (ev) => {
      if (ev.ctrlKey && ev.key === 'k') {
        ev.preventDefault();
        handled = true;
      }
    });

    const original = createFakeEvent('keydown', {
      ctrlKey: true,
      key: 'л',
      code: 'KeyK',
    });
    env.win.dispatchEvent(original);

    assert.equal(handled, true);
    assert.equal(original.defaultPrevented, true);

    feature.destroy();
  });

  it('does not double-trigger userscript shortcuts (Ctrl+M, Ctrl+B) registered alongside it', () => {
    const env = createFakeEnv();
    let micClicks = 0;
    let sidebarClicks = 0;
    const micBtn = {
      click() {
        micClicks += 1;
      },
      getAttribute: () => null,
      getBoundingClientRect: () => ({ width: 32, height: 32, left: 10, right: 42, top: 10, bottom: 42 }),
    };
    const sidebarBtn = {
      click() {
        sidebarClicks += 1;
      },
      getAttribute: () => null,
      getBoundingClientRect: () => ({ width: 32, height: 32, left: 10, right: 42, top: 10, bottom: 42 }),
    };
    env.doc.querySelectorAll = (sel) => {
      if (sel.includes('speech-dictation-mic-button')) return [micBtn];
      if (sel.includes('side-nav-close-button')) return [sidebarBtn];
      return [];
    };

    // Register layout feature BEFORE dictation/sidebar to verify no double-trigger even in reverse order
    const layoutFeature = createLayoutShortcutsFeature({ doc: env.doc });
    const sidebarFeature = createSidebarToggleFeature({ doc: env.doc });
    const dictationFeature = createDictationFeature({ doc: env.doc });
    layoutFeature.init();
    sidebarFeature.init();
    dictationFeature.init();

    const ctrlM = createFakeEvent('keydown', { ctrlKey: true, key: 'ь', code: 'KeyM' });
    env.input.dispatchEvent(ctrlM);
    assert.equal(micClicks, 1);
    assert.equal(ctrlM.defaultPrevented, true);

    const ctrlB = createFakeEvent('keydown', { ctrlKey: true, key: 'и', code: 'KeyB' });
    env.input.dispatchEvent(ctrlB);
    assert.equal(sidebarClicks, 1);
    assert.equal(ctrlB.defaultPrevented, true);

    dictationFeature.destroy();
    sidebarFeature.destroy();
    layoutFeature.destroy();
  });

  it('removes listeners cleanly on destroy()', () => {
    const env = createFakeEnv();
    const feature = createLayoutShortcutsFeature({ doc: env.doc });
    feature.init();
    feature.destroy();

    let sawNormalized = false;
    env.doc.addEventListener('keydown', (ev) => {
      if (ev.key === 'O') {
        sawNormalized = true;
        ev.preventDefault();
      }
    });

    const ev = createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: 'Щ', code: 'KeyO' });
    env.input.dispatchEvent(ev);
    assert.equal(sawNormalized, false);
    assert.equal(ev.defaultPrevented, false);
  });
});
