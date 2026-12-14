import { drawItemIcon } from './item-icons.js';

// Load on demand so opening the game does not decode two large images.
function loadScene(art) {
  return new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = art === 'camp' ? 'assets/share/camp.jpg' : 'assets/share/wolf.jpg';
  });
}

function star(g, x, y, r, color) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * i / 5;
    const d = i % 2 ? r * .47 : r;
    g.lineTo(x + d * Math.sin(a), y - d * Math.cos(a));
  }
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

export async function renderSharePoster(payload, { footer = '小红书搜「微光守望」' } = {}) {
  const scene = await loadScene(payload.art);
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1200;
  const g = canvas.getContext('2d');
  g.scale(1.25, 1.25);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const gold = '#ffda89';
  const text = (value, y, size, color, weight = 700) => {
    g.font = `${weight} ${size}px "PingFang SC","Microsoft YaHei",sans-serif`;
    const width = g.measureText(value).width;
    if (width > 640) g.font = `${weight} ${Math.floor(size * 640 / width)}px "PingFang SC","Microsoft YaHei",sans-serif`;
    g.fillStyle = color;
    g.fillText(value, 360, y);
  };

  g.fillStyle = '#06152e';
  g.fillRect(0, 0, 720, 960);
  if (scene) g.drawImage(scene, 0, 0, 720, 720);
  else {
    // The result must still be shareable if the host cannot decode a local JPEG.
    const light = g.createRadialGradient(360, 340, 4, 360, 340, 380);
    light.addColorStop(0, '#386883');
    light.addColorStop(1, '#06152e');
    g.fillStyle = light;
    g.fillRect(0, 0, 720, 720);
    text('微光守望', 166, 74, gold);
    g.save();
    g.translate(210, 240);
    g.scale(3.75, 3.75);
    drawItemIcon(g, payload.art === 'camp' ? 'wagon' : 'watchtower');
    g.restore();
  }
  const fade = g.createLinearGradient(0, 484, 0, 960);
  fade.addColorStop(0, 'rgba(6,21,46,0)');
  fade.addColorStop(.28, 'rgba(6,21,46,.87)');
  fade.addColorStop(.49, '#081c38');
  fade.addColorStop(1, '#040e22');
  g.fillStyle = fade;
  g.fillRect(0, 484, 720, 476);

  // Gold glints echo the star above the title without boxing in the artwork.
  text(payload.badge, 624, 28, gold);
  const inset = g.measureText(payload.badge).width / 2 + 25;
  for (const sign of [-1, 1]) {
    g.save();
    g.translate(360 + sign * inset, 623);
    g.scale(sign, 1);
    const line = g.createLinearGradient(0, 0, 132, 0);
    line.addColorStop(0, gold);
    line.addColorStop(1, 'rgba(255,218,137,0)');
    g.fillStyle = line;
    g.fillRect(0, -1, 132, 2);
    g.rotate(Math.PI / 4);
    g.fillRect(-4, -4, 8, 8);
    g.restore();
  }
  const title = g.createLinearGradient(0, 665, 0, 742);
  title.addColorStop(0, '#fffef6');
  title.addColorStop(1, '#ffdfa2');
  text(payload.headline, 704, 70, title, 800);
  if (payload.items) {
    payload.items.forEach((id, i) => {
      g.save();
      g.translate(360 + (i - (payload.items.length - 1) / 2) * 152, 816);
      g.shadowColor = '#f6a53d';
      g.shadowBlur = 22;
      g.scale(1.8, 1.8);
      g.translate(-40, -32);
      drawItemIcon(g, id);
      g.restore();
    });
  } else {
    if (payload.stars) {
      for (let i = 0; i < 3; i++) {
        star(g, 360 + (i - 1) * 61, i === 1 ? 777 : 782, i === 1 ? 28 : 22,
          i < payload.stars ? gold : '#41536b');
      }
    }
    text(payload.detail, payload.stars ? 844 : 798, 32, '#e4f4ff', 600);
  }
  text(footer, 918, 23, '#a2bad4', 500);
  return canvas.toDataURL('image/jpeg', .94);
}
