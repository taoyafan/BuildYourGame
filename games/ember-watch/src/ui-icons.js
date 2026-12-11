/**
 * 纯 Canvas 2D 奇幻矢量图标库（彻底替代跨端割裂的系统 Emoji）
 * 兼容浏览器与微信小游戏 CanvasRenderingContext2D。
 */

export function drawIcon(ctx, id, cx, cy, size, accent = '#ffd275') {
  const r = size * 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (id) {
    case 'heart':
    case 'campfire_heal': {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.72);
      ctx.bezierCurveTo(-r * 1.05, r * 0.1, -r * 0.95, -r * 0.85, 0, -r * 0.28);
      ctx.bezierCurveTo(r * 0.95, -r * 0.85, r * 1.05, r * 0.1, 0, r * 0.72);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(-r * 0.34, -r * 0.22, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'heart_empty': {
      ctx.strokeStyle = 'rgba(180,196,220,0.45)';
      ctx.lineWidth = Math.max(1.5, size * 0.09);
      ctx.beginPath();
      ctx.moveTo(0, r * 0.72);
      ctx.bezierCurveTo(-r * 1.05, r * 0.1, -r * 0.95, -r * 0.85, 0, -r * 0.28);
      ctx.bezierCurveTo(r * 0.95, -r * 0.85, r * 1.05, r * 0.1, 0, r * 0.72);
      ctx.stroke();
      break;
    }
    case 'ember': {
      const g = ctx.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0, '#fff2b2');
      g.addColorStop(0.5, '#ffaa3b');
      g.addColorStop(1, '#e85d1a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.9);
      ctx.lineTo(r * 0.65, 0);
      ctx.lineTo(0, r * 0.9);
      ctx.lineTo(-r * 0.65, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fff3cc';
      ctx.lineWidth = Math.max(1, size * 0.06);
      ctx.stroke();
      break;
    }
    case 'coin': {
      const g = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r * 0.9);
      g.addColorStop(0, '#fff4b8');
      g.addColorStop(0.65, '#f2b84b');
      g.addColorStop(1, '#b87618');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffe599';
      ctx.lineWidth = Math.max(1.2, size * 0.07);
      ctx.stroke();
      ctx.fillStyle = '#fff8dc';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.42);
      ctx.lineTo(r * 0.24, 0);
      ctx.lineTo(0, r * 0.42);
      ctx.lineTo(-r * 0.24, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'pause': {
      ctx.fillStyle = accent;
      const bw = r * 0.34, bh = r * 1.15;
      ctx.fillRect(-r * 0.52, -bh / 2, bw, bh);
      ctx.fillRect(r * 0.18, -bh / 2, bw, bh);
      break;
    }
    case 'sound_on':
    case 'sound_off': {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-r * 0.68, -r * 0.28);
      ctx.lineTo(-r * 0.26, -r * 0.28);
      ctx.lineTo(r * 0.16, -r * 0.66);
      ctx.lineTo(r * 0.16, r * 0.66);
      ctx.lineTo(-r * 0.26, r * 0.28);
      ctx.lineTo(-r * 0.68, r * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(1.6, size * 0.09);
      if (id === 'sound_on') {
        ctx.beginPath();
        ctx.arc(r * 0.2, 0, r * 0.36, -0.7, 0.7);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r * 0.2, 0, r * 0.64, -0.75, 0.75);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#ff8a75';
        ctx.beginPath();
        ctx.moveTo(r * 0.36, -r * 0.34);
        ctx.lineTo(r * 0.84, r * 0.34);
        ctx.moveTo(r * 0.84, -r * 0.34);
        ctx.lineTo(r * 0.36, r * 0.34);
        ctx.stroke();
      }
      break;
    }
    case 'settings': {
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(1.6, size * 0.1);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56);
        ctx.lineTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
        ctx.stroke();
      }
      break;
    }
    case 'rank': {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.68);
      ctx.lineTo(r * 0.55, -r * 0.68);
      ctx.lineTo(r * 0.38, r * 0.12);
      ctx.lineTo(-r * 0.38, r * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-r * 0.14, r * 0.12, r * 0.28, r * 0.42);
      ctx.fillRect(-r * 0.46, r * 0.52, r * 0.92, r * 0.2);
      break;
    }
    case 'refresh': {
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(1.8, size * 0.11);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0.3, Math.PI * 1.78);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(r * 0.62, -r * 0.52);
      ctx.lineTo(r * 0.82, -r * 0.08);
      ctx.lineTo(r * 0.36, -r * 0.16);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'star':
    case 'star_empty': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? r * 0.86 : r * 0.38;
        const x = Math.cos(ang) * rad;
        const y = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      if (id === 'star') {
        ctx.fillStyle = '#ffd86b';
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(200,214,235,0.4)';
        ctx.lineWidth = Math.max(1.2, size * 0.08);
        ctx.stroke();
      }
      break;
    }
    case 'lock': {
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(1.6, size * 0.1);
      ctx.beginPath();
      ctx.arc(0, -r * 0.22, r * 0.34, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.fillRect(-r * 0.52, -r * 0.14, r * 1.04, r * 0.78);
      break;
    }
    case 'spear':
    case 'sharp_spear':
    case 'swift_throw':
    case 'spear_pouch': {
      ctx.rotate(-Math.PI / 4);
      ctx.strokeStyle = '#d9b88c';
      ctx.lineWidth = Math.max(2, size * 0.11);
      ctx.beginPath();
      ctx.moveTo(-r * 0.82, 0);
      ctx.lineTo(r * 0.45, 0);
      ctx.stroke();
      ctx.fillStyle = id === 'sharp_spear' ? '#fff0a8' : '#8ef2ff';
      ctx.beginPath();
      ctx.moveTo(r * 0.94, 0);
      ctx.lineTo(r * 0.24, -r * 0.3);
      ctx.lineTo(r * 0.36, 0);
      ctx.lineTo(r * 0.24, r * 0.3);
      ctx.closePath();
      ctx.fill();
      if (id === 'swift_throw' || id === 'spear_pouch') {
        ctx.strokeStyle = '#ffd275';
        ctx.lineWidth = Math.max(1.4, size * 0.08);
        ctx.beginPath();
        ctx.moveTo(-r * 0.75, -r * 0.34);
        ctx.lineTo(-r * 0.15, -r * 0.34);
        ctx.moveTo(-r * 0.65, r * 0.34);
        ctx.lineTo(-r * 0.05, r * 0.34);
        ctx.stroke();
      }
      break;
    }
    case 'lance': {
      ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = '#c5dcf2';
      ctx.beginPath();
      ctx.moveTo(r * 0.96, 0);
      ctx.lineTo(-r * 0.35, -r * 0.34);
      ctx.lineTo(-r * 0.18, 0);
      ctx.lineTo(-r * 0.35, r * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffd275';
      ctx.lineWidth = Math.max(2, size * 0.1);
      ctx.beginPath();
      ctx.moveTo(-r * 0.85, 0);
      ctx.lineTo(-r * 0.15, 0);
      ctx.stroke();
      break;
    }
    case 'blast':
    case 'flame_gate':
    case 'torch_thrower':
    case 'torch_radius':
    case 'torch_haste': {
      const g = ctx.createRadialGradient(0, r * 0.15, r * 0.1, 0, 0, r * 0.9);
      g.addColorStop(0, '#fff7b8');
      g.addColorStop(0.55, '#ff912b');
      g.addColorStop(1, '#d93d18');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.88);
      ctx.quadraticCurveTo(r * 0.78, -r * 0.1, r * 0.56, r * 0.52);
      ctx.quadraticCurveTo(0, r * 0.94, -r * 0.56, r * 0.52);
      ctx.quadraticCurveTo(-r * 0.78, -r * 0.1, 0, -r * 0.88);
      ctx.fill();
      if (id === 'torch_radius' || id === 'blast') {
        ctx.strokeStyle = 'rgba(255,214,120,0.85)';
        ctx.lineWidth = Math.max(1.4, size * 0.07);
        ctx.beginPath();
        ctx.arc(0, r * 0.08, r * 0.82, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'frost_hunter':
    case 'frost_pool': {
      ctx.strokeStyle = '#8ef2ff';
      ctx.lineWidth = Math.max(1.8, size * 0.1);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * -r * 0.8, Math.sin(a) * -r * 0.8);
        ctx.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
        ctx.stroke();
      }
      ctx.fillStyle = '#d9fbff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'arbalest': {
      ctx.strokeStyle = '#d2a062';
      ctx.lineWidth = Math.max(2, size * 0.11);
      ctx.beginPath();
      ctx.arc(-r * 0.08, 0, r * 0.62, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      ctx.strokeStyle = '#c5dcf2';
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, 0);
      ctx.lineTo(r * 0.82, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffd275';
      ctx.beginPath();
      ctx.moveTo(r * 0.9, 0);
      ctx.lineTo(r * 0.45, -r * 0.22);
      ctx.lineTo(r * 0.45, r * 0.22);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'spike_barricade': {
      ctx.strokeStyle = '#c58f55';
      ctx.lineWidth = Math.max(2.2, size * 0.13);
      ctx.beginPath();
      ctx.moveTo(-r * 0.68, r * 0.65);
      ctx.lineTo(r * 0.68, -r * 0.65);
      ctx.moveTo(r * 0.68, r * 0.65);
      ctx.lineTo(-r * 0.68, -r * 0.65);
      ctx.moveTo(-r * 0.8, r * 0.18);
      ctx.lineTo(r * 0.8, r * 0.18);
      ctx.stroke();
      break;
    }
    case 'snare_traps': {
      ctx.strokeStyle = '#b4c6db';
      ctx.lineWidth = Math.max(1.8, size * 0.1);
      ctx.beginPath();
      ctx.arc(0, r * 0.1, r * 0.66, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#ff9c66';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * r * 0.26, r * 0.1);
        ctx.lineTo(i * r * 0.26 - r * 0.08, -r * 0.18);
        ctx.lineTo(i * r * 0.26 + r * 0.08, -r * 0.18);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'rapid_pierce':
    case 'knockback':
    case 'triple_volley': {
      ctx.fillStyle = id === 'triple_volley' ? '#d8a6ff' : '#ffe078';
      ctx.beginPath();
      ctx.moveTo(r * 0.16, -r * 0.88);
      ctx.lineTo(-r * 0.44, r * 0.08);
      ctx.lineTo(r * 0.06, r * 0.08);
      ctx.lineTo(-r * 0.16, r * 0.88);
      ctx.lineTo(r * 0.48, -r * 0.08);
      ctx.lineTo(-r * 0.04, -r * 0.08);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'hook':
    case 'magnet': {
      ctx.strokeStyle = id === 'magnet' ? '#ff7c66' : '#ffd275';
      ctx.lineWidth = Math.max(2.2, size * 0.13);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.56, 0, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.56, 0);
      ctx.lineTo(-r * 0.56, -r * 0.56);
      ctx.moveTo(r * 0.56, 0);
      ctx.lineTo(r * 0.56, -r * 0.56);
      ctx.stroke();
      break;
    }
    case 'drummer':
    case 'war_rally': {
      ctx.fillStyle = '#c85038';
      ctx.beginPath();
      ctx.moveTo(-r * 0.48, -r * 0.72);
      ctx.lineTo(r * 0.68, -r * 0.36);
      ctx.lineTo(-r * 0.48, r * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffd275';
      ctx.lineWidth = Math.max(2, size * 0.11);
      ctx.beginPath();
      ctx.moveTo(-r * 0.48, -r * 0.76);
      ctx.lineTo(-r * 0.48, r * 0.82);
      ctx.stroke();
      break;
    }
    case 'collector': {
      drawIcon(ctx, 'ember', 0, 0, size * 0.92);
      ctx.strokeStyle = '#ffd86b';
      ctx.lineWidth = Math.max(1.5, size * 0.08);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'crow_scout': {
      ctx.fillStyle = '#7ff5e0';
      ctx.beginPath();
      ctx.moveTo(-r * 0.82, -r * 0.15);
      ctx.quadraticCurveTo(-r * 0.25, -r * 0.72, 0, -r * 0.12);
      ctx.quadraticCurveTo(r * 0.25, -r * 0.72, r * 0.82, -r * 0.15);
      ctx.quadraticCurveTo(r * 0.25, r * 0.18, 0, r * 0.52);
      ctx.quadraticCurveTo(-r * 0.25, r * 0.18, -r * 0.82, -r * 0.15);
      ctx.fill();
      break;
    }
    default: {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}
