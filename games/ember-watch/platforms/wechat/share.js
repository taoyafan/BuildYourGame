import { drawItemIcon } from '../../src/item-icons.js';

const art = { wolf: 'assets/share/wolf.jpg', camp: 'assets/share/camp.jpg' };
export function defaultCard() {
  return { title: '雪夜来袭，一支标枪，你能守住几座烽火台？', imageUrl: art.wolf };
}

function enableMenu(host) {
  if (typeof host.showShareMenu !== 'function') return;
  const menus = ['shareAppMessage'];
  try { host.onShareAppMessage?.(defaultCard); } catch {}
  // Timeline is gated by the client. Leave its preview as the actual game screen.
  try {
    if (typeof host.onShareTimeline === 'function' && host.canIUse?.('onShareTimeline') !== false) {
      host.onShareTimeline(defaultCard);
      menus.push('shareTimeline');
    }
  } catch {}
  const friendsOnly = () => {
    try { host.showShareMenu({ menus: ['shareAppMessage'], fail() {} }); } catch {}
  };
  try { host.showShareMenu({ menus, fail: friendsOnly }); } catch { friendsOnly(); }
}

function drawStar(g, x, earned) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5, r = i % 2 ? 10 : 21;
    g.lineTo(x + Math.sin(a) * r, 339 - Math.cos(a) * r);
  }
  g.closePath();
  g.fillStyle = earned ? '#ffda84' : '#627589';
  g.fill();
}

// Both source paintings have a title at the top and a subject on the right.
// Keep the result on the left and leave the wolf's eyes and the raven visible.
function paintCard(canvas, image, story) {
  const g = canvas.getContext('2d');
  g.drawImage(image, 0, 44, 900, 720, 0, 0, 750, 600);
  const shade = g.createLinearGradient(0, 208, 0, 600);
  shade.addColorStop(0, 'rgba(3,14,35,0)');
  shade.addColorStop(.67, 'rgba(3,14,35,0.16)');
  shade.addColorStop(1, '#041128');
  g.fillStyle = shade;
  g.fillRect(0, 208, 750, 392);
  const backing = g.createRadialGradient(110, 486, 36, 110, 486, 370);
  backing.addColorStop(0, 'rgba(3,14,35,0.96)');
  backing.addColorStop(.6, 'rgba(3,14,35,0.78)');
  backing.addColorStop(1, 'rgba(3,14,35,0)');
  g.fillStyle = backing;
  g.fillRect(0, 0, 750, 600);
  const line = (value, y, size, maxWidth, color) => {
    g.font = 'bold ' + size + 'px sans-serif';
    const width = g.measureText(value).width;
    if (width > maxWidth) g.font = 'bold ' + Math.floor(size * maxWidth / width) + 'px sans-serif';
    g.fillStyle = color;
    g.fillText(value, 40, y);
  };
  if (story.stars) {
    for (let i = 0; i < 3; i++) drawStar(g, 60 + i * 51, i < story.stars);
  }
  line(story.badge, 406, 32, 360, '#ffda84');
  line(story.headline, 482, 59, 390, '#fff7dc');
  if (story.items?.length) {
    story.items.forEach((id, i) => {
      g.save();
      try {
        g.translate(35 + 115 * i, 496);
        g.scale(1.28, 1.28);
        drawItemIcon(g, id);
      } finally { g.restore(); }
    });
  } else if (story.detail) {
    line(story.detail, 557, 32, 660, '#e1f3ff');
  }
  return canvas.toTempFilePathSync({ fileType: 'jpg', quality: .9, destWidth: 750, destHeight: 600 });
}

export function createWechatShare(host, blocked = () => false) {
  enableMenu(host);
  if (typeof host.shareAppMessage !== 'function') return null;
  const images = new Map();
  let canvas;
  // Keep the actual share call on the tap stack, even when decoding is slow.
  function preload(key) {
    if (images.has(key)) return;
    try {
      const image = host.createImage();
      const entry = { image, ready: false };
      images.set(key, entry);
      image.onload = () => { entry.ready = true; };
      image.onerror = () => images.delete(key);
      image.src = art[key];
    } catch { images.delete(key); }
  }
  function cardFor(story) {
    const card = { title: story.shareTitle, imageUrl: art[story.art] };
    const entry = images.get(story.art);
    if (!entry?.ready) return card;
    try {
      if (!canvas) {
        canvas = host.createCanvas();
        canvas.width = 750;
        canvas.height = 600;
      }
      const path = paintCard(canvas, entry.image, story);
      if (path) card.imageUrl = path;
    } catch {
      // The native 2D canvas or temporary file storage may be unavailable.
      canvas = null;
    }
    return card;
  }
  return {
    progressInSettings: true,
    action({ title, story, onFailure }) {
      if (blocked()) return null;
      preload(story().art);
      return {
        icon: 'share', title,
        run() {
          if (blocked()) return;
          try { host.shareAppMessage(cardFor(story())); }
          catch { onFailure?.('微信暂时无法打开分享'); }
        },
      };
    },
  };
}
