export function webHost() {
  const controls = document.createElement('section');
  controls.id = 'game-panel-actions';
  controls.setAttribute('role', 'dialog');
  document.body.appendChild(controls);
  const probe = document.createElement('span');
  probe.className = 'safe-area-probe';
  document.body.appendChild(probe);
  let panel;
  return {
    layer(name) {
      const canvas = document.createElement('canvas');
      canvas.id = 'game-' + name + '-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.hidden = true;
      document.body.appendChild(canvas);
      if (name === 'panel') panel = canvas;
      return { canvas, dirty() {}, visible(on, clip = 0) {
        if (canvas.hidden === on) canvas.hidden = !on;
        if (name === 'panel') canvas.style.clipPath = clip ? 'inset(' + clip + 'px 0 0)' : '';
      } };
    },
    viewport() {
      const css = getComputedStyle(probe);
      return { width: window.innerWidth, height: window.innerHeight, ratio: Math.min(2, window.devicePixelRatio || 1),
        top: parseFloat(css.paddingTop) || 12, bottom: parseFloat(css.paddingBottom) || 0 };
    },
    onResize(resize) {
      window.addEventListener('resize', resize);
      new MutationObserver(resize).observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    },
    listen(surface) {
      panel.addEventListener('pointerdown', e => {
        if (e.isPrimary === false || e.button !== 0) return;
        panel.setPointerCapture(e.pointerId);
        surface.down(e.pointerId, e.clientX, e.clientY);
      });
      panel.addEventListener('pointermove', e => surface.move(e.pointerId, e.clientX, e.clientY));
      panel.addEventListener('pointerup', e => surface.up(e.pointerId, e.clientX, e.clientY));
      panel.addEventListener('pointercancel', surface.cancel);
      panel.addEventListener('lostpointercapture', surface.cancel);
      panel.addEventListener('wheel', e => { e.preventDefault(); surface.scroll(e.deltaY); }, { passive: false });
      document.addEventListener('visibilitychange', surface.cancel);
      window.addEventListener('blur', surface.cancel);
    },
    describe(model) {
      controls.hidden = !model;
      controls.textContent = '';
      if (!model) return;
      controls.setAttribute('aria-label', model.title);
      for (const item of [...(model.rows || []).flatMap(row => row.cells || row), ...(model.actions || [])]) {
        const node = document.createElement(item.run ? 'button' : 'p');
        node.textContent = [item.description || item.title, item.detail, item.status].filter(Boolean).join(' ');
        if (item.run) { node.disabled = Boolean(item.disabled); node.onclick = item.run; }
        controls.appendChild(node);
      }
    },
  };
}
