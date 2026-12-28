// Appended only to the studio promo render for 《2027 睡》, never to the player build.
const promoStrokesSpec = [
  // 2027 (centered at X=200, fine nib=1, fast natural handwriting)
  { nib: 1, d: 'M86 205 C96 182 128 180 132 199 C135 216 105 236 84 252 Q112 249 136 250' },
  { nib: 1, d: 'M180 189 C155 193 148 242 170 250 C193 256 206 210 184 190' },
  { nib: 1, d: 'M216 204 C226 182 256 181 260 199 C263 216 234 236 214 252 Q240 249 264 250' },
  { nib: 1, d: 'M278 193 Q300 189 320 188 C308 210 296 233 288 256' },
  // 睡 - 目 (standard 5 strokes, medium nib=2)
  { nib: 2, d: 'M78 394 Q76 472 74 544' },
  { nib: 2, d: 'M82 392 Q108 372 128 362 Q134 456 128 564' },
  { nib: 2, d: 'M80 440 Q104 431 126 426' },
  { nib: 2, d: 'M78 486 Q103 477 125 473' },
  { nib: 2, d: 'M76 536 Q102 527 125 524' },
  // 睡 - 垂 (standard 8 strokes, medium nib=2, calligraphic posture)
  { nib: 2, d: 'M208 318 Q232 314 254 316 Q230 348 192 378' },
  { nib: 2, d: 'M162 406 Q216 392 276 382' },
  { nib: 2, d: 'M222 364 Q218 456 218 552' },
  { nib: 2, d: 'M140 480 Q232 454 334 446' },
  { nib: 2, d: 'M166 430 Q174 468 184 504' },
  { nib: 2, d: 'M278 416 Q268 462 256 502' },
  { nib: 2, d: 'M172 522 Q220 512 274 506' },
  { nib: 2, d: 'M160 568 Q226 558 294 554' }
]

function buildPromoStrokes() {
  // Fast paced: 0.05s immediate first drop! 2027 finishes at ~1.65s, click-switch nib ~0.65s, 睡 finishes at ~5.8s.
  let ms = 50
  return promoStrokesSpec.map((item, idx) => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    p.setAttribute('d', item.d)
    const length = p.getTotalLength(), steps = Math.max(8, Math.ceil(length / 4.5))
    const duration = idx < 4 ? (140 + length * 1.45) : (95 + length * 1.25)
    const points = Array.from({ length: steps + 1 }, (_, n) => {
      const u = n / steps, v = 0.45 * u + 0.275 * (1 - cos(PI * u))
      const { x, y } = p.getPointAtLength(length * v)
      return [x, y, 0, ms + duration * u]
    })
    // Pause at idx===3 for simulated bottom-bar click to switch brush nib!
    const pauseMs = idx === 3 ? 680 : (idx === 8 ? 110 : 48)
    ms += duration + pauseMs
    return { ...makeStroke(points), nib: item.nib, _t0: points[0][3] / 1000, _t1: points[points.length - 1][3] / 1000 }
  })
}

function drawMockDock(g, t, tSwitchNib, tSwitchStyle, tFinish) {
  const dockAlpha = t < tFinish ? 1 : Math.max(0, 1 - (t - tFinish) / 0.35)
  if (dockAlpha <= 0) return
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = dockAlpha

  // Bottom frosted glass pill matching real 0.4.5 UI
  const bx = 42, by = 1716, bw = 996, bh = 136, r = 68
  g.fillStyle = 'rgba(2, 25, 50, 0.72)'
  g.strokeStyle = 'rgba(201, 248, 255, 0.30)'
  g.lineWidth = 2.5
  g.beginPath()
  g.roundRect(bx, by, bw, bh, r)
  g.fill()
  g.stroke()

  const labels = ['\u753b\u7b14', '\u9c7c\u7fa4', '\u6a61\u76ae', '\u64a4\u9500', '\u6e05\u7a7a', '\u5b8c\u6210']
  const colW = (bw - 24) / 6
  const pressedIdx =
    (t >= tSwitchNib && t <= tSwitchNib + 0.38) ? 0 :
    (t >= tSwitchStyle && t <= tSwitchStyle + 0.35) ? 1 :
    (t >= tFinish - 0.25 && t <= tFinish + 0.15) ? 5 : -1

  labels.forEach((txt, i) => {
    const cx = bx + 12 + colW * (i + 0.5), cy = by + bh / 2
    const isFinish = i === 5
    const active = i === pressedIdx || (i === 0 && pressedIdx === -1)
    if (isFinish || active) {
      g.fillStyle = isFinish ? '#ffdfa0' : (i === pressedIdx ? 'rgba(255, 223, 160, 0.35)' : 'rgba(86, 149, 180, 0.36)')
      g.beginPath()
      g.roundRect(cx - colW * 0.44, by + 14, colW * 0.88, bh - 28, 50)
      g.fill()
    }
    g.fillStyle = isFinish ? '#082945' : (active ? '#fff0be' : '#e6f7ff')
    g.font = (isFinish ? 'bold ' : '') + '30px "Microsoft YaHei","PingFang SC",sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(txt, cx, cy + 2)
  })

  // Floating mini brush-thickness pill during nib switch!
  if (t >= tSwitchNib + 0.08 && t <= tSwitchNib + 0.62) {
    const pop = Math.min(1, (t - tSwitchNib - 0.08) / 0.1, (tSwitchNib + 0.62 - t) / 0.12)
    g.globalAlpha = dockAlpha * Math.max(0, pop)
    const px = 42, py = 1608, pw = 420, ph = 84
    g.fillStyle = 'rgba(2, 25, 50, 0.88)'
    g.strokeStyle = 'rgba(255, 223, 160, 0.45)'
    g.lineWidth = 2.5
    g.beginPath()
    g.roundRect(px, py, pw, ph, 42)
    g.fill()
    g.stroke()
    const dots = [10, 18, 28]
    const chosen = t >= tSwitchNib + 0.32 ? 2 : 0
    dots.forEach((d, idx) => {
      const dx = px + 88 + idx * 122, dy = py + ph / 2
      if (idx === chosen) {
        g.fillStyle = 'rgba(255, 223, 160, 0.28)'
        g.beginPath(); g.arc(dx, dy, 30, 0, tau); g.fill()
      }
      g.fillStyle = idx === chosen ? '#ffdfa0' : '#bce6f8'
      g.beginPath(); g.arc(dx, dy, d / 2, 0, tau); g.fill()
    })
  }
  g.restore()
}

function drawTouchCursor(g, x, y, pressing) {
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  const r = pressing ? 28 : 34
  const grad = g.createRadialGradient(x, y, 4, x, y, r * 1.9)
  grad.addColorStop(0, pressing ? 'rgba(255, 232, 168, 0.85)' : 'rgba(255, 245, 220, 0.45)')
  grad.addColorStop(1, 'rgba(255, 220, 130, 0)')
  g.fillStyle = grad
  g.beginPath(); g.arc(x, y, r * 1.9, 0, tau); g.fill()
  g.strokeStyle = 'rgba(255, 250, 235, 0.92)'
  g.lineWidth = 3.5
  g.beginPath(); g.arc(x, y, r * 0.68, 0, tau); g.stroke()
  g.restore()
}

function drawPromoSubtitles(g, t, tDoneWrite, tFinish, end) {
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.textAlign = 'center'
  g.shadowColor = '#001530'
  g.shadowBlur = 18
  g.shadowOffsetY = 4

  if (t < tDoneWrite - 0.1) {
    const a = Math.min(1, (tDoneWrite - 0.1 - t) / 0.25)
    g.globalAlpha = a
    g.fillStyle = '#fff9e6'
    g.font = 'bold 54px "Microsoft YaHei","PingFang SC",sans-serif'
    g.fillText('\u8de8\u5e74\u7ed9 2027 \u8bb8\u4e2a\u6700\u6d6a\u6f2b\u7684\u613f\u2026', 540, 215)
  } else if (t < tFinish + 0.1) {
    const a = Math.min(1, (t - tDoneWrite + 0.1) / 0.25, (tFinish + 0.1 - t) / 0.25)
    g.globalAlpha = Math.max(0, a)
    g.fillStyle = '#fff9e6'
    g.font = 'bold 56px "Microsoft YaHei","PingFang SC",sans-serif'
    g.fillText('\u8d2f\u5f7b\u5927\u7761\u7406\u8bba\uff1a2027 \u5148\u7761\u4e2a\u597d\u89c9', 540, 215)
  } else {
    const a = Math.min(1, (t - tFinish - 0.1) / 0.3, (end - 0.3 - t) / 0.3)
    g.globalAlpha = Math.max(0, a)
    g.fillStyle = '#fff9e6'
    g.font = 'bold 54px "Microsoft YaHei","PingFang SC",sans-serif'
    g.fillText('\u4f60\u7684 2027 \u5173\u952e\u8bcd\u662f\u5565\uff1f', 540, 200)
    g.fillStyle = '#ffd984'
    g.font = 'bold 40px "Microsoft YaHei","PingFang SC",sans-serif'
    g.fillText('\u70b9\u5de6\u4e0b\u89d2\u5c0f\u5de5\u5177\uff0c\u4eb2\u624b\u5582\u51fa\u6765 \ud83d\udc47', 540, 268)
  }
  g.restore()
}

window.render2027ShuiPromo = async () => {
  exporting = true
  time = 24
  demo = false
  done = true
  glass = false
  applyStyle(0)
  idleFish()
  openingFish = free.map(f => ({ ...f }))
  strokes = buildPromoStrokes()
  populate('process')

  // Compress lead so first stroke drops at 0.05s!
  const shift = replayStart - time - 0.05
  replayStart -= shift
  revealEnd -= shift
  replayEnd -= shift
  for (const f of school) { f.reveal -= shift; f.start -= shift }
  replaySounds = replaySounds.map(arr => arr.map(v => Math.max(0, v - shift)))

  const start = time
  const t2027End = replaySounds[3][replaySounds[3].length - 1]
  const tSwitchNib = t2027End + 0.05
  const tDoneWrite = revealEnd - start
  const tSwitchStyle = tDoneWrite + 0.65
  const tBackDeep = tSwitchStyle + 1.55
  const tFinish = tBackDeep + 0.55
  const end = tFinish + 2.35

  const pcm = await tideAudio.mix(end, replaySounds)
  for (let i = 0; i < 36000; i++) pcm[pcm.length - 1 - i] *= i / 36000
  const track = await encodeTrack(pcm)

  // Match renderInto's exact 1080x1920 mapping (with Edge viewport 450x800 = exact 9:16!)
  const toScreen = (lx, ly) => [lx * (1080 / W), ly * (1920 / H)]

  let previous = 0
  const film = await nativeMovie((c, fraction) => {
    const t = fraction * end
    time = start + t
    // Style showcase: switch to glass + sakura mid-video, then return to deep ocean + warm gold for iconic finish!
    if (t >= tSwitchStyle + 0.25 && t < tBackDeep) {
      glass = true; paletteIndex = 2
    } else {
      glass = false; paletteIndex = 0
    }

    const dt = Math.max(0, t - previous)
    previous = t
    renderInto(c, dt)

    // Find active touch cursor position during writing or simulated button clicks
    let curPos = null, pressing = false
    for (let si = 0; si < replaySounds.length; si++) {
      const ts = replaySounds[si]
      if (t >= ts[0] && t <= ts[ts.length - 1]) {
        let lo = 0, hi = ts.length - 1
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ts[m] <= t) lo = m; else hi = m }
        const u = (t - ts[lo]) / Math.max(0.001, ts[hi] - ts[lo])
        const a = strokes[si].points[lo], b = strokes[si].points[hi]
        curPos = toScreen(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u)
        pressing = true
        break
      }
    }
    if (!curPos && t >= tSwitchNib && t <= tSwitchNib + 0.55) {
      curPos = t < tSwitchNib + 0.25 ? [136, 1784] : [374, 1650]
      pressing = true
    } else if (!curPos && t >= tSwitchStyle && t <= tSwitchStyle + 0.35) {
      curPos = [298, 1784]; pressing = true
    } else if (!curPos && t >= tFinish - 0.25 && t <= tFinish + 0.12) {
      curPos = [946, 1784]; pressing = true
    }

    drawMockDock(c, t, tSwitchNib, tSwitchStyle, tFinish)
    if (curPos) drawTouchCursor(c, curPos[0], curPos[1], pressing)
    drawPromoSubtitles(c, t, tDoneWrite, tFinish, end)
  }, end, track, () => {})

  // Also render 1:1 un-squashed 1200x1600 HD cover with native 3.2x vector-sharp fish magnifying lens
  glass = false; paletteIndex = 0
  populate('final')
  time += 0.2
  render(0.033)
  const full = document.createElement('canvas')
  full.width = 1200; full.height = 2400
  const fg = full.getContext('2d')
  const savedCtx = ctx
  ctx = fg
  try {
    fg.setTransform(3, 0, 0, 3, 0, 0)
    if (surface.ready) fg.drawImage(surface, 0, 0, W, H)
    light(time)
    garden(time)
    for (const f of school) {
      if (f.px === undefined) continue
      swim(f.px, f.py, f.heading, f.size, f.shade, time * 11 + f.p, 1, f.bank || 0)
    }
  } finally { ctx = savedCtx }

  const coverTile = document.createElement('canvas')
  coverTile.width = 1200; coverTile.height = 1600
  const cg = coverTile.getContext('2d')
  const cropY = 260
  cg.drawImage(full, 0, cropY, 1200, 1600, 0, 0, 1200, 1600)

  const lx = 224, ly = 464, srcPxX = lx * 3, srcPxY = ly * 3 - cropY
  const lensCX = 955, lensCY = 1330, lensR = 200, zoom = 3.2
  ctx = cg
  try {
    cg.save()
    cg.setTransform(1, 0, 0, 1, 0, 0)
    cg.beginPath(); cg.arc(lensCX, lensCY, lensR - 5, 0, tau); cg.clip()
    const bg = cg.createRadialGradient(lensCX, lensCY - 40, 20, lensCX, lensCY, lensR)
    bg.addColorStop(0, '#073b73'); bg.addColorStop(1, '#011942')
    cg.fillStyle = bg; cg.fillRect(lensCX - lensR, lensCY - lensR, lensR * 2, lensR * 2)
    const ZS = 3 * zoom
    cg.setTransform(ZS, 0, 0, ZS, lensCX - lx * ZS, lensCY - ly * ZS)
    for (const f of school) {
      if (f.px === undefined || Math.abs(f.px - lx) > 55 || Math.abs(f.py - ly) > 55) continue
      swim(f.px, f.py, f.heading, f.size, f.shade, time * 11 + f.p, 1, f.bank || 0)
    }
    cg.restore()

    cg.save()
    cg.setTransform(1, 0, 0, 1, 0, 0)
    cg.strokeStyle = '#ffe599'; cg.lineWidth = 5
    cg.beginPath(); cg.arc(srcPxX, srcPxY, 24, 0, tau); cg.stroke()
    cg.setLineDash([12, 9])
    cg.beginPath(); cg.moveTo(srcPxX + 18, srcPxY + 18); cg.lineTo(lensCX - 115, lensCY - 160); cg.stroke()
    cg.setLineDash([])
    cg.shadowColor = '#001228'; cg.shadowBlur = 18; cg.shadowOffsetY = 6
    cg.lineWidth = 11
    cg.beginPath(); cg.arc(lensCX, lensCY, lensR - 4, 0, tau); cg.stroke()
    cg.textAlign = 'center'
    cg.fillStyle = '#fff9e6'; cg.font = '900 84px "Microsoft YaHei","PingFang SC",sans-serif'
    cg.fillText('\u653e\u5927\u770b\uff01\u5168\u662f\u6d3b\u9c7c', 600, 128)
    cg.fillStyle = '#ffd984'; cg.font = 'bold 42px "Microsoft YaHei","PingFang SC",sans-serif'
    cg.fillText('2027 \u8d2f\u5f7b\u5927\u7761\u7406\u8bba', 600, 198)
    cg.restore()
  } finally { ctx = savedCtx }

  return { film: await readBlob(film), cover: coverTile.toDataURL('image/jpeg', 0.95), duration: end }
}
