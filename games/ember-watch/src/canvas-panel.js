import { ITEM_RARITY } from './expedition.js';
import { drawItemIcon, drawCoin } from './item-icons.js';

const ink = '#eef1e9';
const muted = '#b8c8c8';
const gold = '#edc980';
const font = 'system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';

function box(ctx, x, y, w, h, r, fill, edge) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.stroke();
  }
}

function wrap(ctx, text, width) {
  const lines = [];
  for (const paragraph of String(text || '').split('\n')) {
    let line = '';
    for (const char of paragraph) {
      if (line && ctx.measureText(line + char).width > width) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
    if (line) lines.push(line);
  }
  return lines;
}

// All dimensions and hit regions use logical screen pixels.
export function createPanelSurface(canvas, onPaint = () => {}) {
  const g = canvas.getContext('2d');
  let view = { width: 1, height: 1, ratio: 1, top: 0, bottom: 0 };
  let model = null, offset = 0, limit = 0, gesture = null, hits = [];
  let clipTop = 0, clipBottom = 0;

  function type(size, weight = 400) {
    g.font = weight + ' ' + size + 'px ' + font;
  }
  function label(value, x, y, color, size, weight, maxWidth) {
    type(size, weight);
    g.fillStyle = color;
    g.fillText(value, x, y, maxWidth);
  }
  let animation = null, reveal = false;
  function icon(row, cx, cy, size) {
    if (!row.icon) return;
    g.save();
    g.translate(cx - size / 2, cy - size * .4);
    g.scale(size / 80, size / 80);
    drawItemIcon(g, row.icon, row.category);
    g.restore();
  }
  function edge(row) {
    if (row.focus || row.selected) return gold;
    const rarity = ITEM_RARITY[row.icon];
    return rarity === 'legendary' ? '#d69650' : rarity === 'rare' ? '#629aba' : '#43595e';
  }
  function fill(row) {
    if (row.disabled) return '#1a2b32';
    if (gesture?.target && gesture.target === row.run && !gesture.drag) return '#50666a';
    if (row.focus || row.selected) return '#42453d';
    return '#263b42';
  }
  function register(row, x, y, w, h) {
    if (row.run && !row.disabled) hits.push({ x, y:Math.max(y,clipTop), right:x+w,
      bottom:Math.min(y+h,clipBottom), run:row.run });
  }
  function paint() {
    if (animation !== null) { cancelAnimationFrame(animation); animation = null; }
    hits = [];
    const { width, height, ratio, top, bottom } = view;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, width, height);
    if (!model) { onPaint(); return; }
    g.fillStyle = 'rgba(5,13,19,.74)';
    if (!model.dock) g.fillRect(0, 0, width, height);
    const w = Math.max(1, Math.min(468, width - 24));
    const x = (width - w) / 2, pad = 16, left = x + pad;
    const inner = Math.max(1, w - 2 * pad);
    const available = Math.max(1, height - top - bottom - 16);
    const rows = (model.rows || []).map(row => {
      if (row.cells) return { row, h:row.slots ? 76 : row.grid ? 58 : 44 };
      if (row.stage) return { row, h:row.fx ? 96 : 58 };
      const textWidth = Math.max(24, inner - (row.icon ? 80 : 24));
      type(15, 650);
      const titles = wrap(g, row.title, textWidth);
      type(12);
      const details = wrap(g, row.detail, textWidth);
      const h = row.image ? 205 : 18 + titles.length * 21 + details.length * 17 + (row.status ? 21 : 0);
      return { row, titles, details, h:row.section ? 6 + titles.length * 21 : Math.max(44, h) };
    });
    type(13);
    const intro = wrap(g, model.body, inner);
    const bodyH = intro.length ? intro.length * 19 + 12 : 0;
    const listHeight = bodyH + rows.reduce((sum, r) => sum + r.h + 7, 0);
    const actions = model.actions || [];
    const header = model.subtitle ? 66 : 59, footer = actions.length ? 66 : 12;
    const panelH = Math.min(available, header + listHeight + footer + 5);
    const y = top + (available - panelH) / (model.dock ? 1 : 2) + 8;
    const panel = g.createLinearGradient(x, y, x + w, y + panelH);
    panel.addColorStop(0, '#294349');
    panel.addColorStop(.32, '#182d35');
    panel.addColorStop(1, '#101e27');
    box(g, x, y, w, panelH, 15, panel, '#58645b');
    g.fillStyle = gold;
    g.fillRect(left, y + 17, 3, 23);
    const reserve = model.balance ? 92 : 0;
    if (model.subtitle) label(model.subtitle, left + 11, y + 54, '#b6c8c7', 11, 500, inner - 12);
    label(model.title, left + 11, y + 35, ink, 20, 700, Math.max(40, inner - 15 - reserve));
    if (model.balance) {
      if (model.balance.endsWith('金币')) {
        type(14,650);
        g.save();
        g.translate(x+w-pad-Math.min(90,g.measureText(model.balance).width)-23,y+20);
        g.scale(.44,.44);
        drawCoin(g);
        g.restore();
      }
      g.textAlign = 'right';
      label(model.balance, x + w - pad, y + 35, gold, 14, 650, 90);
      g.textAlign = 'left';
    }
    clipTop = y + header;
    clipBottom = Math.max(clipTop, y + panelH - footer);
    limit = Math.max(0, listHeight - (clipBottom - clipTop));
    if (reveal) {
      let pos = bodyH;
      for (const { row, h } of rows) {
        if (row.focus || row.stage && row.fx) {
          offset = Math.max(0, pos + h - (clipBottom - clipTop));
          break;
        }
        pos += h + 7;
      }
      reveal = false;
    }
    offset = Math.max(0, Math.min(limit, offset));
    g.save();
    g.beginPath();
    g.rect(left, clipTop, inner, clipBottom - clipTop);
    g.clip();
    let cursor = clipTop - offset;
    for (const line of intro) {
      label(line, left, cursor + 14, model.guide ? gold : muted, 13, 400, inner);
      cursor += 19;
    }
    if (intro.length) cursor += 12;
    rows.forEach(({ row, titles, details, h }) => {
      if (cursor + h >= clipTop && cursor < clipBottom) {
        if (row.cells) {
          const gap = 5, cw = (inner+gap) / row.cells.length - gap;
          row.cells.forEach((cell, i) => {
            const cx = left + i * (cw + gap), mid = cx + cw/2;
            box(g, cx+.5, cursor+1, cw-1, h-2, 8, fill(cell), edge(cell));
            const stacked = row.slots || row.grid;
            const smallIcon = !stacked && cell.icon && cw >= 90;
            if (stacked) icon(cell, mid, cursor + (row.grid ? 20 : 28), row.grid ? 38 : 53);
            if (smallIcon) icon(cell, cx + 18, cursor + h/2, 24);
            g.textAlign = 'center';
            label(cell.title, mid + (smallIcon ? 11 : 0), cursor + (stacked ? h-9 : h/2+5),
              cell.disabled ? muted : cell.focus || cell.selected ? gold : ink,
              stacked || cw < 74 ? 12 : 14, 600, cw - (smallIcon ? 36 : 10));
            g.textAlign = 'left';
            if (cell.focus || cell.selected) {
              g.fillStyle = gold;
              g.fillRect(mid - 10, cursor + h - 4, 20, 3);
            }
            register(cell,cx,cursor,cw,h);
          });
          cursor += h + 7;
          return;
        }
        if (row.stage) {
          icon(row, left + inner/2, cursor + h/2, 70);
          if (row.fx) {
            g.drawImage(row.fx, left + inner/2 - 120, cursor, 240, 96);
            animation = requestAnimationFrame(paint);
          }
          register(row,left,cursor,inner,h);
          cursor += h + 7;
          return;
        }
        if (row.section) {
          titles.forEach((line,i)=>label(line,left+2,cursor+18+i*21,gold,14,650,inner-4));
          cursor += h + 7;
          return;
        }
        box(g, left+.5, cursor + 1, inner-1, h - 2, 9, fill(row), edge(row));
        if (row.image) {
          const w = Math.min(inner, 190 * row.image.naturalWidth / row.image.naturalHeight);
          g.drawImage(row.image, left + (inner - w) / 2, cursor + 7, w, 190);
          cursor += h + 7;
          return;
        }
        if (row.toggle !== undefined) {
          const sx = left + inner - 62, cy = cursor + h/2;
          box(g,sx,cy-12,48,24,12,row.toggle ? '#42857c' : '#56646b');
          g.fillStyle = row.toggle ? '#f8dfaa' : '#bbc5c8';
          g.beginPath(); g.arc(sx + (row.toggle ? 36 : 12),cy,9,0,Math.PI*2); g.fill();
        }
        let tx = left + 12;
        if (row.icon) {
          const cy = cursor + h/2;
          box(g,left+9,cy-22,50,44,8,'#162a32',edge(row));
          icon(row, left+34, cy, 49);
          tx += 57;
        }
        let baseline = cursor + (!details.length && !row.status && titles.length === 1 ? h / 2 + 5 : 23);
        for (const line of titles) { label(line, tx, baseline, row.disabled ? muted : ink, 15, 650, inner); baseline += 21; }
        for (const line of details) { label(line, tx, baseline - 3, muted, 12, 400, inner); baseline += 17; }
        if (row.status) label(row.status, tx, baseline - 1, row.disabled ? muted : gold, 12, 650, inner - (tx - left) - 8);
        register(row,left,cursor,inner,h);
      }
      cursor += h + 7;
    });
    g.restore();
    if (limit > 0 && clipBottom > clipTop) {
      const track = clipBottom - clipTop, thumb = Math.min(track, Math.max(12, track * track / listHeight));
      box(g, x + w - 9, clipTop + (track - thumb) * offset / limit, 3, thumb, 1.5, '#869894');
    }
    const bw = (inner - (actions.length - 1) * 7) / Math.max(1, actions.length);
    actions.forEach((a, i) => {
      const ax = left + i * (bw + 7), ay = y + panelH - 54;
      const primary = a.primary && !a.disabled;
      const pressed = gesture?.target === a.run && !gesture?.drag;
      box(g, ax, ay, bw, 42, 8, primary ? (pressed ? '#d7a54e' : gold) : fill(a), primary ? '#f2dba8' : edge(a));
      g.textAlign = 'center';
      label(a.title, ax + bw / 2, ay + 26, a.disabled ? '#82999c' : primary ? '#2b251c' : ink, 14, 650, Math.max(12, bw - 12));
      g.textAlign = 'left';
      if (!a.disabled) hits.push({ x: ax, y: ay, right: ax + bw, bottom: ay + 42, run: a.run });
    });
    onPaint();
  }
  const hit = (x,y) => hits.find(b => x >= b.x && x < b.right && y >= b.y && y < b.bottom);
  return {
    get model() { return model; },
    show(next) {
      reveal = next?.guide && next.body !== model?.body || next?.rows?.some(r => r.fx);
      if (model?.key !== next?.key) offset = 0;
      gesture = null;
      model = next;
      paint();
    },
    resize(next) {
      view = next;
      const w = Math.max(1, Math.round(next.width * next.ratio)), h = Math.max(1, Math.round(next.height * next.ratio));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      gesture = null;
      paint();
    },
    down(id, x, y) {
      if (!model || gesture) return;
      gesture = { id, x, y, offset, target: hit(x, y)?.run, drag: false, list: y >= clipTop && y < clipBottom };
      if (gesture.target) paint();
    },
    move(id, x, y) {
      if (gesture?.id !== id) return;
      if (!gesture.drag && Math.hypot(x - gesture.x, y - gesture.y) > 7) {
        gesture.drag = true;
        if (gesture.target && !(gesture.list && limit)) paint();
      }
      if (gesture.drag && gesture.list && limit) { offset = gesture.offset + gesture.y - y; paint(); }
    },
    up(id, x, y) {
      if (gesture?.id !== id) return;
      const { target, drag, x: startX, y: startY } = gesture;
      gesture = null;
      if (target) paint();
      if (!drag && target && Math.hypot(x - startX, y - startY) <= 7 && hit(x,y)?.run === target) target();
    },
    cancel() { if (gesture) { gesture = null; paint(); } },
    scroll(dy) { if (limit) { offset += dy; paint(); } },
  };
}
