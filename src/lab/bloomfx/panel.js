// The floating panel every in-page fixer sits in: placement that stays clear of
// the element being fixed, dragging by the header, and staying on screen when
// the panel's own content grows. Injected before any fixer that uses it.
(() => {
  const MINIMIZE_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><line x1="4" y1="11" x2="12" y2="11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"></line></svg>';
  const RESTORE_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><rect x="4" y="4" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"></rect></svg>';

const clamp = (value, limit) => Math.max(0, Math.min(value, limit));

const MARGIN = 16;
const CORNERS = [['bottom', 'right'], ['bottom', 'left'], ['top', 'right'], ['top', 'left']];

const placeWithin = (panel, left, top) => {
  const { width, height } = panel.getBoundingClientRect();

  panel.style.setProperty('right', 'auto', 'important');
  panel.style.setProperty('bottom', 'auto', 'important');
  panel.style.left = `${clamp(left, window.innerWidth - width)}px`;
  panel.style.top = `${clamp(top, window.innerHeight - height)}px`;
};

const cornerFor = ([vertical, horizontal], width, height) => ({
  left: horizontal === 'left' ? MARGIN : window.innerWidth - width - MARGIN,
  top: vertical === 'top' ? MARGIN : window.innerHeight - height - MARGIN
});

const onScreenRect = (el) => {
  const rect = el.getBoundingClientRect();

  return {
    left: Math.max(rect.left, 0),
    top: Math.max(rect.top, 0),
    right: Math.min(rect.right, window.innerWidth),
    bottom: Math.min(rect.bottom, window.innerHeight)
  };
};

const overlaps = (a, b) => (
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
);

// Sit out of the way of the image being edited when a corner allows it. A full
// bleed image leaves nowhere to go, so the default corner is the fallback.
const placeClearOf = (panel, el) => {
  const { width, height } = panel.getBoundingClientRect();
  const target = onScreenRect(el);

  const clear = CORNERS
    .map(corner => cornerFor(corner, width, height))
    .find(({ left, top }) => !overlaps({ left, top, right: left + width, bottom: top + height }, target));

  const spot = clear || cornerFor(CORNERS[0], width, height);
  placeWithin(panel, spot.left, spot.top);
};

const keepOnScreen = (panel, el) => (
  panel.dataset.moved === 'true'
    ? placeWithin(panel, parseFloat(panel.style.left) || 0, parseFloat(panel.style.top) || 0)
    : placeClearOf(panel, el)
);

const makeDraggable = (panel, handle) => {
  let grabX = 0;
  let grabY = 0;

  const move = (event) => placeWithin(panel, event.clientX - grabX, event.clientY - grabY);

  const drop = (event) => {
    delete panel.dataset.dragging;
    handle.releasePointerCapture(event.pointerId);
    handle.removeEventListener('pointermove', move);
    handle.removeEventListener('pointerup', drop);
  };

  handle.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button')) return;

    const rect = panel.getBoundingClientRect();
    grabX = event.clientX - rect.left;
    grabY = event.clientY - rect.top;
    placeWithin(panel, rect.left, rect.top);
    panel.dataset.moved = 'true';
    panel.dataset.dragging = 'true';
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', drop);
    event.preventDefault();
  });
};

  const header = (panel, title, onClose) => {
    const bar = document.createElement('div');
    bar.className = 'bloomlight-panel-header';

    const heading = document.createElement('span');
    heading.className = 'bloomlight-panel-title';
    heading.textContent = title;

    const minimize = document.createElement('button');
    minimize.type = 'button';
    minimize.className = 'bloomlight-panel-button';
    minimize.innerHTML = MINIMIZE_ICON;
    minimize.setAttribute('aria-label', 'Minimize');
    minimize.onclick = () => {
      const minimized = panel.dataset.minimized === 'true';
      panel.dataset.minimized = String(!minimized);
      minimize.innerHTML = minimized ? MINIMIZE_ICON : RESTORE_ICON;
      minimize.setAttribute('aria-label', minimized ? 'Minimize' : 'Restore');
    };

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'bloomlight-panel-button';
    close.textContent = '\u00d7';
    close.setAttribute('aria-label', 'Close');
    close.onclick = onClose;

    bar.append(heading, minimize, close);
    makeDraggable(panel, bar);
    return bar;
  };

  window.__bloomlightPanel = { placeClearOf, keepOnScreen, placeWithin, makeDraggable, header };
})();
