export function safeInsets(info = {}, buttons = [], fallbackRow = 0) {
  const area = info.safeArea || {};
  const status = Math.max(0, Number(area.top) || 0, Number(info.statusBarHeight) || 0);
  let menuBottom = 0;
  for (const rect of buttons) {
    if (!(rect?.width > 0 && rect.height > 0)) continue;
    const edge = Number.isFinite(rect.bottom) ? rect.bottom : rect.top + rect.height;
    if (Number.isFinite(edge)) menuBottom = Math.max(menuBottom, edge);
  }
  const top = menuBottom > 0 ? Math.max(status, menuBottom) : status + fallbackRow;
  const bottom = info.windowHeight > 0 && Number.isFinite(area.bottom)
    ? Math.max(0, info.windowHeight - area.bottom) : 0;
  return { top: Math.max(12, Math.ceil(top + 8)), bottom: Math.ceil(bottom) };
}

// Reserve one native menu row only when the host cannot report its position.
export function gameInsets(info, buttons) {
  return safeInsets(info, buttons, 44);
}

export function textureCanvas() {
  return window.emberHost ? window.emberHost.createCanvas() : document.createElement('canvas');
}

// Keep the text layers sharp without allocating unbounded textures on tablets.
export function uiPixelRatio(width, height, dpr, cap = 3) {
  return Math.min(cap,dpr || 1,Math.sqrt(2400000 / Math.max(1,width*height)));
}
