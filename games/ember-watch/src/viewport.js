export function safeInsets(info = {}, buttons = []) {
  const area = info.safeArea || {};
  let top = Math.max(0, Number(area.top) || 0);
  for (const rect of buttons) {
    if (rect?.width > 0 && rect.height > 0 && Number.isFinite(rect.bottom)) top = Math.max(top, rect.bottom);
  }
  const bottom = info.windowHeight > 0 && Number.isFinite(area.bottom)
    ? Math.max(0, info.windowHeight - area.bottom) : 0;
  return { top: Math.max(12, Math.ceil(top + 8)), bottom: Math.ceil(bottom) };
}

export function textureCanvas() {
  return window.emberHost ? window.emberHost.createCanvas() : document.createElement('canvas');
}
