import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DICTATION_FEATURE_ID,
  createDictationFeature,
  findDictationButton,
  isDictationShortcut,
} from '../src/features/dictation.js';

function createFakeElement(
  tag,
  {
    attrs = {},
    classes = [],
    disabled = false,
    hidden = false,
    display = 'flex',
    visibility = 'visible',
    rect = { width: 32, height: 32, top: 450, left: 880, right: 912, bottom: 482 },
  } = {},
) {
  const children = [];
  const classSet = new Set(classes);
  const attrMap = new Map(Object.entries(attrs));

  const el = {
    tagName: tag.toUpperCase(),
    children,
    parentElement: null,
    ownerDocument: null,
    disabled,
    hidden,
    _display: display,
    _visibility: visibility,
    _rect: rect,
    clickedCount: 0,
    classList: {
      add(...names) {
        for (const n of names) classSet.add(n);
      },
      remove(...names) {
        for (const n of names) classSet.delete(n);
      },
      contains(name) {
        return classSet.has(name);
      },
    },
    setAttribute(k, v) {
      attrMap.set(k, String(v));
      if (k === 'disabled') el.disabled = true;
      if (k === 'hidden') el.hidden = true;
    },
    getAttribute(k) {
      return attrMap.has(k) ? attrMap.get(k) : null;
    },
    removeAttribute(k) {
      attrMap.delete(k);
      if (k === 'disabled') el.disabled = false;
      if (k === 'hidden') el.hidden = false;
    },
    hasAttribute(k) {
      return attrMap.has(k);
    },
    appendChild(child) {
      child.parentElement = el;
      if (el.ownerDocument) setOwnerDocDeep(child, el.ownerDocument);
      children.push(child);
      return child;
    },
    click() {
      el.clickedCount += 1;
    },
    getBoundingClientRect() {
      return el._rect ? { ...el._rect } : { width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 };
    },
    matches(selector) {
      return matchesSelectorList(el, selector);
    },
    closest(selector) {
      let cur = el;
      while (cur) {
        if (cur.matches && cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelector(selector) {
      return el.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll(selector) {
      const results = [];
      const visit = (node) => {
        for (const child of node.children) {
          if (matchesSelectorList(child, selector)) {
            results.push(child);
          }
          visit(child);
        }
      };
      visit(el);
      return results;
    },
  };
  return el;
}

function setOwnerDocDeep(node, doc) {
  node.ownerDocument = doc;
  for (const child of node.children) {
    setOwnerDocDeep(child, doc);
  }
}

function matchesSimple(el, token) {
  if (!el) return false;
  let rest = token.trim();
  if (!rest) return false;

  const attrRegex = /\[([^\]=^]+)(?:(\^?=)"([^"]*)")?\]/g;
  let m;
  while ((m = attrRegex.exec(rest)) !== null) {
    const [, attrName, op, expected] = m;
    const actual = el.getAttribute(attrName);
    if (op === undefined) {
      if (actual === null) return false;
    } else if (op === '=') {
      if (actual !== expected) return false;
    } else if (op === '^=') {
      if (typeof actual !== 'string' || !actual.startsWith(expected)) return false;
    }
  }
  rest = rest.replace(attrRegex, '');

  const classMatches = rest.match(/\.[A-Za-z0-9_-]+/g) || [];
  for (const cls of classMatches) {
    if (!el.classList.contains(cls.slice(1))) return false;
  }
  rest = rest.replace(/\.[A-Za-z0-9_-]+/g, '');

  if (rest && rest !== '*') {
    if (el.tagName !== rest.toUpperCase()) return false;
  }
  return true;
}

function matchesCompoundDescendant(el, selector) {
  const parts = selector.trim().match(/(?:\[[^\]]*\]|\S)+/g) || [];
  if (parts.length === 0) return false;
  if (!matchesSimple(el, parts[parts.length - 1])) return false;
  let cur = el.parentElement;
  for (let i = parts.length - 2; i >= 0; i -= 1) {
    let matched = false;
    while (cur) {
      if (matchesSimple(cur, parts[i])) {
        matched = true;
        cur = cur.parentElement;
        break;
      }
      cur = cur.parentElement;
    }
    if (!matched) return false;
  }
  return true;
}

function matchesSelectorList(el, selectorList) {
  return selectorList
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .some((part) => matchesCompoundDescendant(el, part));
}

function createFakeEvent(type, props = {}) {
  return {
    type,
    key: '',
    code: '',
    keyCode: 0,
    shiftKey: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    repeat: false,
    isComposing: false,
    defaultPrevented: false,
    propagationStopped: false,
    immediatePropagationStopped: false,
    getModifierState() {
      return false;
    },
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      this.propagationStopped = true;
    },
    stopImmediatePropagation() {
      this.immediatePropagationStopped = true;
    },
    ...props,
  };
}

function createFakeDictationEnv({ includeButton = true } = {}) {
  const winListeners = new Map();
  const html = createFakeElement('html');
  const body = createFakeElement('body');
  html.appendChild(body);

  const inputArea = createFakeElement('input-area-v2');
  const input = createFakeElement('div', {
    classes: ['ql-editor'],
    attrs: { contenteditable: 'true', role: 'textbox', 'aria-label': 'Enter a prompt for Gemini' },
  });
  inputArea.appendChild(input);

  const micContainer = createFakeElement('div', {
    classes: ['mic-button-container', 'persistent-mic'],
  });
  const micComponent = createFakeElement('speech-dictation-mic-button', {
    classes: ['speech-dictation-mic-button'],
  });
  const micWrapper = createFakeElement('div', {
    attrs: { 'data-node-type': 'speech_dictation_mic_button' },
    classes: ['gem-mic-button-wrapper', 'lm-enabled'],
  });
  const gemIconButton = createFakeElement('gem-icon-button', {
    classes: ['mat-mdc-tooltip-trigger', 'speech_dictation_mic_button'],
  });
  const micBtn = createFakeElement('button', {
    attrs: {
      type: 'button',
      'aria-label': 'Dictate (^⇧D)',
      'aria-pressed': 'false',
      'aria-disabled': 'false',
    },
    classes: ['mdc-icon-button', 'mat-mdc-icon-button'],
  });

  if (includeButton) {
    gemIconButton.appendChild(micBtn);
    micWrapper.appendChild(gemIconButton);
    micComponent.appendChild(micWrapper);
    micContainer.appendChild(micComponent);
    inputArea.appendChild(micContainer);
  }

  const dialog = createFakeElement('div', { attrs: { role: 'dialog', 'aria-modal': 'true' } });
  const dialogInput = createFakeElement('input', { attrs: { type: 'search' } });
  dialog.appendChild(dialogInput);

  body.appendChild(inputArea);
  body.appendChild(dialog);

  const defaultView = {
    innerWidth: 1280,
    addEventListener(type, fn, options) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push({ fn, capture: Boolean(options?.capture ?? options) });
    },
    removeEventListener(type, fn) {
      if (!winListeners.has(type)) return;
      winListeners.set(type, winListeners.get(type).filter((entry) => entry.fn !== fn));
    },
    dispatchEvent(event) {
      const list = winListeners.get(event.type) ?? [];
      for (const { fn } of list) fn(event);
    },
    getComputedStyle(el) {
      return {
        display: el.hidden ? 'none' : el._display || 'block',
        visibility: el._visibility || 'visible',
      };
    },
  };

  const doc = {
    activeElement: input,
    documentElement: html,
    body,
    defaultView,
    querySelector(sel) {
      return html.querySelector(sel);
    },
    querySelectorAll(sel) {
      return html.querySelectorAll(sel);
    },
  };

  setOwnerDocDeep(html, doc);

  const dispatchKey = (props) => {
    const ev = createFakeEvent('keydown', props);
    defaultView.dispatchEvent(ev);
    return ev;
  };

  return { doc, body, inputArea, input, micComponent, micBtn, dialog, dialogInput, dispatchKey };
}

describe('isDictationShortcut', () => {
  it('matches Ctrl+M across case, alternate layouts, and non-Latin layouts via event.code', () => {
    assert.equal(isDictationShortcut(createFakeEvent('keydown', { ctrlKey: true, key: 'm', code: 'KeyM' })), true);
    assert.equal(isDictationShortcut(createFakeEvent('keydown', { ctrlKey: true, key: 'M', code: 'KeyM' })), true);
    // Alternate Latin layout where 'm' sits on a different physical key
    assert.equal(isDictationShortcut(createFakeEvent('keydown', { ctrlKey: true, key: 'm', code: 'KeyN' })), true);
    // Non-Latin layout (e.g. Cyrillic 'ь' at physical KeyM)
    assert.equal(isDictationShortcut(createFakeEvent('keydown', { ctrlKey: true, key: 'ь', code: 'KeyM' })), true);
  });

  it('rejects other keys, Latin layout physical KeyM collisions, extra modifiers, IME, and AltGraph', () => {
    // Plain 'm' without Ctrl
    assert.equal(isDictationShortcut(createFakeEvent('keydown', { key: 'm', code: 'KeyM' })), false);
    // Alternate Latin layout where physical KeyM emits another ASCII letter must not trigger Ctrl+M
    assert.equal(isDictationShortcut(createFakeEvent('keydown', { ctrlKey: true, key: 'k', code: 'KeyM' })), false);
    // Extra modifiers
    assert.equal(isDictationShortcut(createFakeEvent('keydown', { ctrlKey: true, shiftKey: true, key: 'M', code: 'KeyM' })), false);
    assert.equal(isDictationShortcut(createFakeEvent('keydown', { ctrlKey: true, altKey: true, key: 'm', code: 'KeyM' })), false);
    assert.equal(isDictationShortcut(createFakeEvent('keydown', { ctrlKey: true, metaKey: true, key: 'm', code: 'KeyM' })), false);
    assert.equal(isDictationShortcut(createFakeEvent('keydown', { metaKey: true, key: 'm', code: 'KeyM' })), false);
    // IME composition and AltGraph
    assert.equal(isDictationShortcut(createFakeEvent('keydown', { ctrlKey: true, key: 'm', code: 'KeyM', isComposing: true })), false);
    assert.equal(isDictationShortcut(createFakeEvent('keydown', { ctrlKey: true, key: 'm', code: 'KeyM', keyCode: 229 })), false);
    assert.equal(
      isDictationShortcut(
        createFakeEvent('keydown', {
          ctrlKey: true,
          key: 'm',
          code: 'KeyM',
          getModifierState: (mod) => mod === 'AltGraph',
        }),
      ),
      false,
    );
  });
});

describe('findDictationButton', () => {
  it('finds live Gemini speech-dictation-mic-button and skips hidden, disabled, inert, or offscreen duplicates', () => {
    const env = createFakeDictationEnv({ includeButton: false });

    const hiddenHost = createFakeElement('speech-dictation-mic-button', { display: 'none' });
    const hiddenBtn = createFakeElement('button', {
      attrs: { 'aria-label': 'Dictate (^⇧D)' },
      rect: { width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 },
    });
    hiddenHost.appendChild(hiddenBtn);

    const disabledHost = createFakeElement('speech-dictation-mic-button');
    const disabledBtn = createFakeElement('button', {
      attrs: { 'aria-label': 'Dictate (^⇧D)', 'aria-disabled': 'true' },
    });
    disabledHost.appendChild(disabledBtn);

    const offscreenHost = createFakeElement('speech-dictation-mic-button');
    const offscreenBtn = createFakeElement('button', {
      attrs: { 'aria-label': 'Dictate (^⇧D)' },
      rect: { width: 32, height: 32, top: 450, left: 1320, right: 1352, bottom: 482 },
    });
    offscreenHost.appendChild(offscreenBtn);

    const inertHost = createFakeElement('speech-dictation-mic-button', { attrs: { inert: '' } });
    const inertBtn = createFakeElement('button', { attrs: { 'aria-label': 'Dictate (^⇧D)' } });
    inertHost.appendChild(inertBtn);

    const visibleHost = createFakeElement('speech-dictation-mic-button');
    const visibleBtn = createFakeElement('button', {
      attrs: { 'aria-label': 'Диктовать (^⇧D)', 'aria-pressed': 'false', 'aria-disabled': 'false' },
    });
    visibleHost.appendChild(visibleBtn);

    env.inputArea.appendChild(hiddenHost);
    env.inputArea.appendChild(disabledHost);
    env.inputArea.appendChild(offscreenHost);
    env.inputArea.appendChild(inertHost);
    env.inputArea.appendChild(visibleHost);

    assert.equal(findDictationButton(env.doc), visibleBtn);
  });

  it('supports legacy button class, data-node-type, and aria-label fallbacks', () => {
    // Legacy button directly carrying .speech_dictation_mic_button
    const env1 = createFakeDictationEnv({ includeButton: false });
    const legacyBtn = createFakeElement('button', {
      classes: ['speech_dictation_mic_button'],
      attrs: { 'aria-label': 'Microphone' },
    });
    env1.inputArea.appendChild(legacyBtn);
    assert.equal(findDictationButton(env1.doc), legacyBtn);

    // Fallback by aria-label prefix ("Dictate (^⇧D)")
    const env2 = createFakeDictationEnv({ includeButton: false });
    const dictateBtn = createFakeElement('button', {
      attrs: { 'aria-label': 'Dictate (^⇧D)' },
    });
    env2.inputArea.appendChild(dictateBtn);
    assert.equal(findDictationButton(env2.doc), dictateBtn);

    // Fallback by "Use microphone" aria-label
    const env3 = createFakeDictationEnv({ includeButton: false });
    const micAriaBtn = createFakeElement('button', {
      attrs: { 'aria-label': 'Use microphone' },
    });
    env3.inputArea.appendChild(micAriaBtn);
    assert.equal(findDictationButton(env3.doc), micAriaBtn);
  });
});

describe('dictation feature', () => {
  it('clicks the dictation button on Ctrl+M while keeping focus in the prompt input', () => {
    const env = createFakeDictationEnv();
    const feature = createDictationFeature({ doc: env.doc });
    assert.equal(feature.id, DICTATION_FEATURE_ID);
    feature.init();

    env.doc.activeElement = env.input;
    const ev = env.dispatchKey({ ctrlKey: true, key: 'm', code: 'KeyM', target: env.input });
    assert.equal(ev.defaultPrevented, true);
    assert.equal(ev.propagationStopped, true);
    assert.equal(ev.immediatePropagationStopped, true);
    assert.equal(env.micBtn.clickedCount, 1);
    assert.equal(env.doc.activeElement, env.input);

    // Also works when body is focused without stealing focus
    env.doc.activeElement = env.body;
    const ev2 = env.dispatchKey({ ctrlKey: true, key: 'm', code: 'KeyM', target: env.body });
    assert.equal(ev2.defaultPrevented, true);
    assert.equal(env.micBtn.clickedCount, 2);
    assert.equal(env.doc.activeElement, env.body);

    feature.destroy();
  });

  it('prevents default on held Ctrl+M repeat without toggling dictation repeatedly', () => {
    const env = createFakeDictationEnv();
    const feature = createDictationFeature({ doc: env.doc });
    feature.init();

    const initial = env.dispatchKey({ ctrlKey: true, key: 'm', code: 'KeyM', repeat: false, target: env.input });
    const repeated = env.dispatchKey({ ctrlKey: true, key: 'm', code: 'KeyM', repeat: true, target: env.input });

    assert.equal(initial.defaultPrevented, true);
    assert.equal(repeated.defaultPrevented, true);
    assert.equal(repeated.propagationStopped, true);
    assert.equal(env.micBtn.clickedCount, 1, 'repeat keydown must not toggle dictation repeatedly');

    feature.destroy();
  });

  it('does not trigger inside overlays or when no dictation button exists', () => {
    const env = createFakeDictationEnv();
    const feature = createDictationFeature({ doc: env.doc });
    feature.init();

    env.doc.activeElement = env.dialogInput;
    const overlayEv = env.dispatchKey({ ctrlKey: true, key: 'm', code: 'KeyM', target: env.dialogInput });
    assert.equal(overlayEv.defaultPrevented, false);
    assert.equal(env.micBtn.clickedCount, 0);
    feature.destroy();

    const emptyEnv = createFakeDictationEnv({ includeButton: false });
    const emptyFeature = createDictationFeature({ doc: emptyEnv.doc });
    emptyFeature.init();

    const noBtnEv = emptyEnv.dispatchKey({ ctrlKey: true, key: 'm', code: 'KeyM', target: emptyEnv.input });
    assert.equal(noBtnEv.defaultPrevented, false);
    emptyFeature.destroy();
  });

  it('removes listeners cleanly on destroy()', () => {
    const env = createFakeDictationEnv();
    const feature = createDictationFeature({ doc: env.doc });
    feature.init();
    feature.destroy();

    const ev = env.dispatchKey({ ctrlKey: true, key: 'm', code: 'KeyM', target: env.input });
    assert.equal(ev.defaultPrevented, false);
    assert.equal(env.micBtn.clickedCount, 0);
  });
});
