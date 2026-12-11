// ==UserScript==
// @name         Kimai Bigger Time Picker
// @namespace    kimai-bigger-time-picker
// @version      1.2.0
// @description  Large, resizable hour-by-minute grid for Kimai's begin/end time dropdown; opens at 06:00-18:00 by default.
// @match        https://*.kimai.cloud/*
// @homepageURL  https://github.com/awarkamp/kimai-extension
// @supportURL   https://github.com/awarkamp/kimai-extension/issues
// @updateURL    https://raw.githubusercontent.com/awarkamp/kimai-extension/main/kimai-bigger-time-picker.user.js
// @downloadURL  https://raw.githubusercontent.com/awarkamp/kimai-extension/main/kimai-bigger-time-picker.user.js
// @grant        none
// @run-at       document-idle
// ==/UserScript==

/*
 * Kimai Bigger Time Picker
 *
 * Kimai renders the begin/end time presets as a 340px-high dropdown with
 * 4 columns that always starts at 00:00. This script rebuilds that dropdown
 * as a large grid: one row per hour, one column per minute slot.
 *
 * - All 24 hours stay in the list and remain scrollable.
 * - The list opens scrolled to your preferred range (default 06–18) and is
 *   sized to show exactly that range.
 * - Change the range with the From/To selectors at the bottom of the dropdown.
 * - Drag the handle at the bottom to make the window taller or shorter;
 *   that height is remembered until you pick a new range.
 *
 * Settings are kept in this site's localStorage.
 * The rebuilt entries are clones of Kimai's own <a data-form-widget="copy-data">
 * links, so Kimai's own click handler fills in the field as usual.
 */
(() => {
  'use strict';

  const CSS = `/* Kimai Bigger Time Picker */

.dropdown-menu.ktp-enhanced {
  padding: 0.5rem;
  width: max-content;
  min-width: 0;
  max-width: calc(100vw - 16px);
}

.dropdown-menu.ktp-enhanced > .ktp-hidden-original {
  display: none !important;
}

.ktp-grid {
  height: 400px;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  padding-right: 4px;
}

.ktp-row {
  display: grid;
  grid-template-columns: repeat(var(--ktp-cols, 4), 4.75rem);
  gap: 0.3rem;
  margin-bottom: 0.25rem;
}

.ktp-grid .dropdown-item.ktp-item {
  /* Kimai's theme (Tabler) gives dropdown items a large min-width; undo it */
  min-width: 0 !important;
  width: auto !important;
  max-width: 100%;
  margin: 0 !important;
  box-sizing: border-box;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center !important;
  text-align: center;
  white-space: nowrap;
  padding: 0.5rem 0.25rem !important;
  font-size: 1rem;
  font-variant-numeric: tabular-nums;
  border-radius: 4px;
  border: 1px solid rgba(128, 128, 128, 0.3);
}

.ktp-grid .dropdown-item.ktp-item:hover {
  background: rgba(128, 128, 128, 0.18);
}

.ktp-grid .dropdown-item.ktp-full-hour {
  font-weight: 600;
}

.ktp-grid .dropdown-item.ktp-item.active {
  background: var(--tblr-primary, #206bc4);
  color: #fff;
  border-color: transparent;
}

.ktp-handle {
  height: 12px;
  margin: 2px 0;
  cursor: ns-resize;
  touch-action: none;
  display: flex;
  align-items: center;
  justify-content: center;
}

.ktp-handle::before {
  content: "";
  width: 40px;
  height: 4px;
  border-radius: 2px;
  background: var(--tblr-border-color-dark, rgba(0, 0, 0, 0.25));
}

.ktp-handle:hover::before {
  background: var(--tblr-primary, #206bc4);
}

.ktp-footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  padding-top: 0.4rem;
  border-top: 1px solid var(--tblr-border-color, rgba(0, 0, 0, 0.1));
  font-size: 0.85rem;
}

.ktp-footer .ktp-reset {
  white-space: nowrap;
  padding-left: 0.25rem;
  padding-right: 0.25rem;
}

.ktp-footer .ktp-select {
  width: auto;
  padding-top: 0.15rem;
  padding-bottom: 0.15rem;
}
`;


  const style = document.createElement('style');
  style.textContent = CSS;
  (document.head || document.documentElement).appendChild(style);

  const STORE_KEY = 'kimai-bigger-time-picker';
  const DEFAULTS = { startHour: 6, endHour: 18, height: null };

  function loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      return { ...DEFAULTS, ...s };
    } catch (e) {
      return { ...DEFAULTS };
    }
  }
  function saveSettings(s) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
  }
  let settings = loadSettings();

  const pad2 = (n) => String(n).padStart(2, '0');

  /** "14:30", "2:30 PM", "2:30 pm" -> minutes since midnight, or null */
  function parseTime(str) {
    const m = String(str).trim().match(/^(\d{1,2})[:.](\d{2})\s*([ap]\.?\s?m\.?)?$/i);
    if (!m) return null;
    let h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    if (m[3]) {
      const pm = /^p/i.test(m[3]);
      if (h === 12) h = pm ? 12 : 0;
      else if (pm) h += 12;
    }
    return h * 60 + min;
  }

  function findTimeDropdown(toggle) {
    const group = toggle.closest('.input-group');
    if (!group || !group.querySelector('input[data-timepicker]')) return null;
    return group.querySelector('.dropdown-menu');
  }

  function hourSelect(value) {
    const sel = document.createElement('select');
    sel.className = 'form-select form-select-sm ktp-select';
    for (let h = 0; h < 24; h++) {
      const o = document.createElement('option');
      o.value = String(h);
      o.textContent = `${pad2(h)}:00`;
      if (h === value) o.selected = true;
      sel.appendChild(o);
    }
    return sel;
  }

  function build(menu) {
    const originals = [...menu.querySelectorAll('a[data-form-widget="copy-data"]')]
      .filter((a) => !a.closest('.ktp-grid'));
    if (originals.length === 0) return;

    // Group entries by hour.
    const byHour = new Map();
    const minuteSlots = new Set();
    for (const a of originals) {
      const t = parseTime(a.dataset.value);
      if (t === null) continue;
      const h = Math.floor(t / 60);
      const mm = t % 60;
      minuteSlots.add(mm);
      if (!byHour.has(h)) byHour.set(h, new Map());
      byHour.get(h).set(mm, a);
    }
    if (byHour.size === 0) return; // unknown format, leave Kimai's dropdown alone

    const slots = [...minuteSlots].sort((a, b) => a - b);
    const grid = document.createElement('div');
    grid.className = 'ktp-grid';
    grid.style.setProperty('--ktp-cols', String(slots.length));

    const hours = [...byHour.keys()].sort((a, b) => a - b);
    for (const h of hours) {
      const row = document.createElement('div');
      row.className = 'ktp-row';
      row.dataset.hour = String(h);
      for (const mm of slots) {
        const src = byHour.get(h).get(mm);
        if (src) {
          const a = src.cloneNode(true);
          a.classList.add('ktp-item');
          a.dataset.minutes = String(h * 60 + mm);
          if (mm === 0) a.classList.add('ktp-full-hour');
          row.appendChild(a);
        } else {
          row.appendChild(document.createElement('span'));
        }
      }
      grid.appendChild(row);
    }

    // Resize handle.
    const handle = document.createElement('div');
    handle.className = 'ktp-handle';
    handle.title = 'Drag to resize';

    // Footer with range selectors.
    const footer = document.createElement('div');
    footer.className = 'ktp-footer';
    const from = hourSelect(settings.startHour);
    const to = hourSelect(settings.endHour);
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'btn btn-sm btn-link ktp-reset';
    reset.textContent = 'Fit range';
    reset.title = 'Size the window to show exactly the selected range';
    const l1 = document.createElement('span'); l1.textContent = 'From';
    const l2 = document.createElement('span'); l2.textContent = 'to';
    footer.append(l1, from, l2, to, reset);

    // Keep clicks/drags inside the controls from closing the dropdown.
    for (const el of [footer, handle]) {
      for (const type of ['click', 'mousedown', 'pointerdown']) {
        el.addEventListener(type, (e) => e.stopPropagation());
      }
    }

    const onRangeChange = () => {
      let s = parseInt(from.value, 10);
      let e = parseInt(to.value, 10);
      if (e < s) [s, e] = [e, s];
      settings = { ...loadSettings(), startHour: s, endHour: e, height: null };
      saveSettings(settings);
      from.value = String(s);
      to.value = String(e);
      refresh(menu, { scrollToRange: true });
    };
    from.addEventListener('change', onRangeChange);
    to.addEventListener('change', onRangeChange);
    reset.addEventListener('click', (e) => {
      e.preventDefault();
      settings = { ...loadSettings(), height: null };
      saveSettings(settings);
      refresh(menu, { scrollToRange: true });
    });

    // Drag-to-resize.
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      const startY = e.clientY;
      const startH = grid.getBoundingClientRect().height;
      const move = (ev) => {
        const h = Math.max(120, startH + (ev.clientY - startY));
        grid.style.height = `${h}px`;
      };
      const up = () => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        handle.removeEventListener('pointercancel', up);
        settings = { ...loadSettings(), height: Math.round(grid.getBoundingClientRect().height) };
        saveSettings(settings);
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', up);
    });

    // Hide Kimai's own columns, add ours.
    for (const child of [...menu.children]) child.classList.add('ktp-hidden-original');
    menu.append(grid, handle, footer);
    menu.classList.add('ktp-enhanced');
    menu.classList.remove('pre-scrollable');
  }

  /** Pixel offset of a row inside the grid's scrollable content. */
  function rowTop(grid, row) {
    return row.getBoundingClientRect().top - grid.getBoundingClientRect().top + grid.scrollTop;
  }

  function refresh(menu, { scrollToRange = true } = {}) {
    settings = loadSettings();
    const { startHour, endHour } = settings;
    const grid = menu.querySelector('.ktp-grid');
    if (!grid) return;

    // Sync selectors (another dropdown may have changed the settings).
    const [from, to] = menu.querySelectorAll('.ktp-select');
    if (from) from.value = String(startHour);
    if (to) to.value = String(endHour);

    // Highlight the current value of the field.
    const input = menu.closest('.input-group')?.querySelector('input[data-timepicker]');
    const current = input ? parseTime(input.value) : null;
    let active = null;
    for (const a of menu.querySelectorAll('.ktp-item')) {
      const isActive = current !== null && parseInt(a.dataset.minutes, 10) === current;
      a.classList.toggle('active', isActive);
      if (isActive) active = a;
    }

    // Height: user-dragged height, or exactly the selected range.
    const rows = [...grid.querySelectorAll('.ktp-row')];
    const startRow = rows.find((r) => parseInt(r.dataset.hour, 10) >= startHour) || rows[0];
    const endRow = [...rows].reverse().find((r) => parseInt(r.dataset.hour, 10) <= endHour) || rows[rows.length - 1];
    let height = settings.height;
    if (!height) {
      height = rowTop(grid, endRow) + endRow.offsetHeight - rowTop(grid, startRow);
    }
    // Don't grow past the bottom of the window.
    const available = window.innerHeight - grid.getBoundingClientRect().top - 90;
    height = Math.max(120, Math.min(height, Math.max(available, 240)));
    grid.style.height = `${Math.round(height)}px`;

    // Scroll: open at the start of the range; if the field's current
    // time would be out of view, scroll so it's visible instead.
    if (scrollToRange) {
      let top = rowTop(grid, startRow);
      if (active) {
        const r = active.closest('.ktp-row');
        const rt = rowTop(grid, r);
        if (rt < top || rt + r.offsetHeight > top + height) {
          top = Math.max(0, rt - height / 2 + r.offsetHeight / 2);
        }
      }
      grid.scrollTop = top;
    }

    // The menu is wider than Kimai's original, so keep it inside the window.
    // (Uses the CSS `translate` property, which Bootstrap's own positioning doesn't touch.)
    menu.style.translate = '';
    const r = menu.getBoundingClientRect();
    const pad = 8;
    let dx = 0;
    if (r.left < pad) dx = pad - r.left;
    else if (r.right > window.innerWidth - pad) dx = window.innerWidth - pad - r.right;
    if (dx) menu.style.translate = `${dx}px 0`;
  }

  // Forms are often loaded into modals via AJAX, so enhance lazily when a
  // time dropdown toggle is clicked (capture phase, before Bootstrap opens it).
  document.addEventListener('click', (e) => {
    const toggle = e.target.closest?.('.btn-duration-preset, [data-bs-toggle="dropdown"]');
    if (!toggle) return;
    const menu = findTimeDropdown(toggle);
    if (!menu) return;
    if (!menu.classList.contains('ktp-enhanced')) build(menu);
    if (menu.classList.contains('ktp-enhanced')) {
      // Wait for Bootstrap to open and position the menu, then size/scroll it.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (menu.classList.contains('show')) refresh(menu);
      }));
    }
  }, true);
})();
