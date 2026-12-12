// Transient effects use a separate low-resolution layer so static HUD text stays sharp.
export function createBattleEffects(layer) {
  const popups = [];
  let banner = null, toast = null, previous = '';
  function paint(view, state, now) {
    const { width, height, top } = view;
    if (banner && banner.until <= now) banner = null;
    if (toast && toast.until <= now) toast = null;
    while (popups.length && popups[0].until <= now) popups.shift();
    const { tutorial, crystal, intel, bars, flash } = state;
    const animated = tutorial || popups.length || bars.length || crystal || flash;
    const key = [width, height, top, banner?.title, toast?.title, intel].join('|');
    if (!animated && key === previous) return;
    previous = animated ? '' : key;
    layer.visible(!!(animated || banner || toast || intel));
    const canvas = layer.canvas;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, width, height);
    if (flash > 0) {
      const grad = g.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.hypot(width,height) / 2);
      grad.addColorStop(0, 'transparent');
      grad.addColorStop(1, 'rgba(230,52,40,' + Math.min(.7, flash) + ')');
      g.fillStyle = grad;
      g.fillRect(0, 0, width, height);
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    function note(text, y, color, size = 14, x = width / 2) {
      g.font = '600 ' + size + 'px system-ui, sans-serif';
      const w = Math.min(width - 24, g.measureText(text).width + 26);
      x = Math.min(width - 12 - w / 2, Math.max(w / 2 + 12, x));
      y = Math.max(top + 14, Math.min(height - view.bottom - 20, y));
      g.fillStyle = 'rgba(10,25,33,.90)';
      g.fillRect(x - w / 2, y - size, w, size * 2);
      g.fillStyle = color;
      g.fillText(text, x, y, w - 16);
    }
    for (const bar of bars) {
      if (bar.y < top + 50) continue;
      g.fillStyle = '#14232a';
      g.fillRect(bar.x - 19, bar.y, 38, 5);
      g.fillStyle = '#eea967';
      g.fillRect(bar.x - 18, bar.y + 1, 36 * bar.ratio, 3);
    }
    const y = Math.max(top + 98, height * .2);
    if (toast) note(toast.title, y, '#ffde9f');
    else if (intel) note(intel, y, '#ffde9f');
    else if (banner) {
      note(banner.title, y, '#ffdfa2', 17);
      if (banner.sub) note(banner.sub, y + 33, '#d5eeed', 12);
    }
    if (tutorial) {
      const phase = (now % 1800) / 1800;
      const x = width / 2 + 27 - phase * 54, y = height * .63 - 23 + phase * 46;
      g.lineWidth = 2;
      g.strokeStyle = '#ffe4af';
      g.beginPath();
      g.arc(x, y, 11, 0, Math.PI * 2);
      g.stroke();
      g.save();
      g.translate(x, y);
      g.beginPath();
      g.moveTo(-4, 13);
      g.lineTo(-4, 0);
      g.bezierCurveTo(-4,-6,3,-6,3,0);
      g.lineTo(3,7);
      g.lineTo(13,10);
      g.quadraticCurveTo(18,12,15,24);
      g.lineTo(13,29);
      g.lineTo(-3,29);
      g.lineTo(-13,16);
      g.quadraticCurveTo(-15,10,-9,11);
      g.closePath();
      g.fillStyle = '#ffedc2';
      g.strokeStyle = '#392f24';
      g.fill(); g.stroke();
      g.restore();
      note('按住拖动，让光圈套住狼身，松手投矛', height * .74, '#f7edcf', 13);
    }
    if (crystal) {
      g.strokeStyle = '#fff0b6';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(crystal.x, crystal.y, 17 + Math.sin(now / 180) * 3, 0, Math.PI * 2);
      g.stroke();
      note('轻点这颗晶石', crystal.y - 44, '#ffe1a3', 13, crystal.x);
    }
    for (const p of popups) {
      const t = (p.until - now) / 750;
      g.globalAlpha = Math.min(1, t * 3);
      g.font = 'bold 16px system-ui, sans-serif';
      g.fillStyle = p.kind === 'normal' ? '#ffffff' : '#ffdb82';
      g.strokeStyle = '#14212a';
      g.lineWidth = 3;
      const y = Math.max(top + 20, p.y - 43 * (1 - t));
      g.strokeText(p.text, p.x, y);
      g.fillText(p.text, p.x, y);
    }
    g.globalAlpha = 1;
    layer.dirty();
  }
  return {
    paint,
    clear() { previous = ''; popups.length = 0; banner = null; layer.visible(false); },
    showBanner(title, sub) { banner = { title, sub, until: performance.now() + 3200 }; },
    toast(title) { toast = { title, until: performance.now() + 2600 }; },
    popup(x, y, text, kind) { popups.push({ x, y, text, kind, until: performance.now() + 750 }); },
  };
}
