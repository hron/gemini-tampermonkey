import {
  findVisibleClickableButton,
  isCtrlLetterShortcut,
  isNodeInOverlay,
} from '../lib/dom.js';

export const SIDEBAR_TOGGLE_FEATURE_ID = 'sidebar-toggle';

export const SIDEBAR_TOGGLE_SELECTORS = [
  // Live Gemini React Sidenav Island (swaps between close/open test IDs)
  'button[data-test-id="side-nav-close-button"]',
  'button[data-test-id="side-nav-open-button"]',
  '[data-test-id="side-nav-close-button"] button',
  '[data-test-id="side-nav-open-button"] button',
  '[data-test-id="side-nav-close-button"]',
  '[data-test-id="side-nav-open-button"]',
  // Angular / mobile Gemini shell
  'button[data-test-id="side-nav-menu-button"]',
  '[data-test-id="side-nav-menu-button"] button',
  '[data-test-id="side-nav-menu-button"]',
  'side-nav-menu-button button',
  'side-nav-sparkle-button button',
  'button.side-nav-menu-button',
  'button.bard-sidenav-toggle-button',
  // ARIA label fallbacks
  'button[aria-label="Close sidebar"]',
  'button[aria-label="Open sidebar"]',
  'button[aria-label="Main menu"]',
  'button[aria-label="Main Menu"]',
  'button[aria-label="Toggle navigation menu"]',
];

export function findSidebarToggleButton(doc = document) {
  return findVisibleClickableButton(SIDEBAR_TOGGLE_SELECTORS, doc);
}

export function isSidebarToggleShortcut(event) {
  return isCtrlLetterShortcut(event, 'b', 'KeyB');
}

export function createSidebarToggleFeature({ doc = document } = {}) {
  const view = doc.defaultView || null;
  const keyTarget = view || doc;

  function handleKeyDown(event) {
    if (!isSidebarToggleShortcut(event)) return;
    if (isNodeInOverlay(doc.activeElement) || isNodeInOverlay(event.target)) {
      return;
    }

    const toggleButton = findSidebarToggleButton(doc);
    if (!toggleButton) return;

    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === 'function') {
      event.stopImmediatePropagation();
    }

    if (!event.repeat) {
      toggleButton.click();
    }
  }

  function init() {
    keyTarget.addEventListener('keydown', handleKeyDown, true);
  }

  function destroy() {
    keyTarget.removeEventListener('keydown', handleKeyDown, true);
  }

  return {
    id: SIDEBAR_TOGGLE_FEATURE_ID,
    init,
    destroy,
  };
}
