import { drawItemIcon } from './item-icons.js';

export function drawBattleHud(ctx, view, state) {
  const { width, height, top, bottom } = view;
  const base = height - bottom - 16;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(12,28,35,.9)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#bc9961';
    ctx.fillRect(x, y, 2, h);
  }
  function text(value, x, y, color, size, max) {
    ctx.fillStyle = color;
    ctx.font = '600 ' + size + 'px system-ui, "PingFang SC", sans-serif';
    ctx.fillText(value, x, y, max);
  }
  for (const cx of [width - 77, width - 31]) {
    ctx.fillStyle = 'rgba(12,28,35,.9)';
    ctx.beginPath();
    ctx.arc(cx, top + 21, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9f967b';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.fillStyle = '#f6dfa6';
  ctx.fillRect(width - 83, top + 14, 4, 14);
  ctx.fillRect(width - 75, top + 14, 4, 14);
  ctx.save();
  ctx.translate(width - 31, top + 21);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#f6dfa6';
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-1.5, -10, 3, 4);
  }
  ctx.restore();
  const nameWidth = Math.max(70, Math.min(width - 114, 235));
  panel(12, top, nameWidth, 41);
  text(state.stage, 21, top + 12, '#f3e3bb', 13, nameWidth - 16);
  text('击退 ' + state.kills, 21, top + 30, '#c1d1d1', 11, 60);
  const track = Math.max(16, nameWidth - 91);
  const step = Math.min(12, track / state.waves.length);
  state.waves.forEach((night, i) => {
    ctx.fillStyle = i === state.night ? '#f2c16a' : i < state.night ? '#8daead' : '#54676c';
    const h = night.kind === 'boss' ? 8 : night.kind === 'elite' ? 6 : 4;
    ctx.fillRect(84 + step * i, top + 30 - h / 2, Math.max(1,step - 2), h);
  });
  panel(12, base - 35, 119, 35);
  ctx.fillStyle = '#9be7e6';
  ctx.beginPath();
  ctx.moveTo(22,base - 19); ctx.lineTo(28,base - 27); ctx.lineTo(35,base - 19); ctx.lineTo(28,base - 10);
  ctx.closePath(); ctx.fill();
  text(String(state.embers), 41, base - 18, '#ecf4e9', 15, 54);
  for (let i = 0; i < state.quiverMax; i++) {
    const x = 13 + 9*i;
    ctx.strokeStyle = i < state.quiver ? '#eed698' : '#748085';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x,base - 43); ctx.lineTo(x + 5,base - 56);
    ctx.lineTo(x + 5,base - 50); ctx.stroke();
  }
  panel(width - 92, base - 35, 80, 35);
  for (let i = 0; i < state.maxHp; i++) {
    const x = width - 80 + 20*i, y = base - 21;
    ctx.fillStyle = i < state.hp ? '#fa8c82' : '#53616a';
    ctx.beginPath(); ctx.moveTo(x + 7,y);
    ctx.bezierCurveTo(x - 2,y - 10,x - 5,y + 1,x + 7,y + 11);
    ctx.bezierCurveTo(x + 20,y + 1,x + 16,y - 10,x + 7,y);
    ctx.fill();
  }
  const columns = Math.max(1, Math.floor((width - 24) / 78));
  state.builds.forEach(({ id, name, level }, i) => {
    const x = 12 + (i % columns) * 78;
    const y = base - 88 - 25 * Math.floor(i / columns);
    panel(x, y, 74, 23);
    ctx.save(); ctx.translate(x + 3, y + 2); ctx.scale(.3,.3); drawItemIcon(ctx, id); ctx.restore();
    text(name + (level > 1 ? ' ' + level : ''), x + 28, y + 12, '#dae5d9', 10, 43);
  });
  if (state.boss !== null) {
    const w = Math.min(220, width - 40);
    panel((width - w)/2, top + 50, w, 23);
    text('暗影狼王', (width - w)/2 + 9, top + 61, '#f7ccc5', 12, 66);
    ctx.fillStyle = '#586065'; ctx.fillRect((width-w)/2 + 75,top + 58,w - 85,5);
    ctx.fillStyle = '#e98e77'; ctx.fillRect((width-w)/2 + 75,top + 58,(w - 85)*state.boss,5);
  }
  ctx.textBaseline = 'alphabetic';
}
