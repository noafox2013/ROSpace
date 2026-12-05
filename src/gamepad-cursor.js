import { menuScrollMultiplier, scrollMenu } from './menu-scrolling.js';

// Browsers cannot move the operating-system pointer, so menus use a visible cursor.
export function createGamepadCursor(id = 'controller-cursor') {
  const cursor = document.createElement('div');
  cursor.id = id;
  cursor.className = 'controller-cursor';
  cursor.setAttribute('aria-hidden', 'true');
  cursor.innerHTML = '<svg viewBox="0 0 24 30"><path d="M2 2v23l6-6 5 9 4-2-5-9h9Z" fill="white" stroke="#142328" stroke-width="2" stroke-linejoin="round"/></svg>';
  let root = null;
  let x = 0, y = 0;
  let hovered = null;
  function highlight(item, focusItem = false) {
    if (hovered === item) return;
    hovered?.classList.remove('controller-hover');
    hovered = item;
    hovered?.classList.add('controller-hover');
    if (focusItem) hovered?.focus({ preventScroll: true });
  }
  function place(item) {
    const rect = item?.getBoundingClientRect();
    x = rect ? rect.left + rect.width / 2 : innerWidth / 2;
    y = rect ? rect.top + rect.height / 2 : innerHeight / 2;
  }
  return {
    hide() { cursor.remove(); root = null; highlight(null); },
    target() { return hovered; },
    update(menu, pad, delta, items, selected = null, focusItem = true) {
      const zoom = Number.parseFloat(getComputedStyle(menu).zoom) || 1;
      if (root !== menu) {
        root = menu;
        menu.append(cursor); // Keep the pointer above modal dialogs in the browser top layer.
        const item = items.includes(document.activeElement) ? document.activeElement : items[0];
        if (zoom > 1) item?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        place(item);
      }
      if (selected) place(selected);
      const bounds = menu.dataset.side ? menu.getBoundingClientRect() : { left: 0, right: innerWidth, top: 0, bottom: innerHeight };
      x = Math.max(bounds.left + 1, Math.min(bounds.right - 2, x + pad.x * 400 * delta));
      y = Math.max(bounds.top + 1, Math.min(bounds.bottom - 2, y + pad.y * 400 * delta));
      cursor.style.transform = `translate(${x / zoom}px, ${y / zoom}px)`;
      if (pad.lookY) {
        scrollMenu(menu, document.elementFromPoint(x, y), pad.lookY * 420 * menuScrollMultiplier * delta / zoom);
      }
      const hit = document.elementFromPoint(x, y);
      const target = hit?.closest('button, select, input, [tabindex="0"]');
      highlight(items.includes(target) ? target : null, focusItem);
      return hovered;
    },
  };
}
