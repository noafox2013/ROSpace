export const menuScrollMultiplier = 2;

// Scroll the panel under the pointer, falling back to the open menu.
export function scrollMenu(menu, hit, amount, respectOverscroll = false) {
  let panel = menu.contains(hit) ? hit : menu;
  let scrolled = false;
  while (panel && menu.contains(panel) && amount) {
    if (panel.clientHeight < panel.scrollHeight) {
      const style = getComputedStyle(panel);
      if (/auto|scroll/.test(style.overflowY)) {
        const before = panel.scrollTop;
        panel.scrollTop = Math.max(0, Math.min(panel.scrollHeight - panel.clientHeight, before + amount));
        const moved = panel.scrollTop - before;
        scrolled ||= moved !== 0;
        amount -= moved;
        if (respectOverscroll && style.overscrollBehaviorY !== 'auto') break;
      }
    }
    if (panel === menu) break;
    panel = panel.parentElement;
  }
  return scrolled;
}

export function scrollMenuWithWheel(event) {
  const { deltaMode, deltaX, deltaY } = event;
  if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey
    || Math.abs(deltaY) <= Math.abs(deltaX)) return;

  const menu = event.currentTarget;
  const style = getComputedStyle(menu);
  let unit = 1 / (Number.parseFloat(style.zoom) || 1);
  if (deltaMode === WheelEvent.DOM_DELTA_LINE) {
    unit = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize);
  } else if (deltaMode === WheelEvent.DOM_DELTA_PAGE) {
    unit = menu.clientHeight;
  }
  if (scrollMenu(menu, event.target, deltaY * unit * menuScrollMultiplier, true)) event.preventDefault();
}
