// Appended only to the studio promo render for 《玻璃海爱心》 (built from live 0.4.5), never to the player build.
function sampleHeartPoints(cx, cy, sx, sy, steps, startFrac, endFrac, startMs, durMs) {
  const pts = []
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    const frac = startFrac + (endFrac - startFrac) * u
    const t = tau * frac
    const x = cx + sx * Math.pow(sin(t), 3)
    const y = cy - sy * (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t))
    pts.push([x, y, 0, startMs + durMs * u])
  }
  return pts
}

function samplePathPoints(d, startMs, durMs, stepPx) {
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  p.setAttribute('d', d)
  const len = p.getTotalLength()
  const steps = Math.max(8, Math.ceil(len / (stepPx || 4.0)))
  return Array.from({ length: steps + 1 }, (_, i) => {
    const u = i / steps
    const v = 0.5 * u + 0.25 * (1 - cos(PI * u))
    const { x, y } = p.getPointAtLength(len * v)
    return [x, y, 0, startMs + durMs * u]
  })
}

function buildGlassHeartStrokes() {
  // Stroke 0: Main giant warm-gold heart (0.04s -> 1.80s)
  const mainHeart = makeStroke(sampleHeartPoints(200, 326, 134, 7.6, 140, 0, 1, 40, 1760))
  mainHeart.nib = 2

  // Stroke 1: Inner nested heart traced along the 灵感 guide (3.65s -> 4.65s)
  const innerHeart = makeStroke(sampleHeartPoints(200, 330, 74, 4.2, 90, 0, 1, 3650, 1000))
  innerHeart.nib = 0

  // Strokes 2-4: Bold downward golden fish arrow ↓ pointing straight to bottom-center mini-tool (9.30s -> 10.05s)
  const shaft = makeStroke(samplePathPoints('M200 518 Q198 588 200 662', 9300, 380, 3.6))
  shaft.nib = 2
  const wingL = makeStroke(samplePathPoints('M156 618 Q178 642 200 664', 9690, 180, 3.6))
  wingL.nib = 2
  const wingR = makeStroke(samplePathPoints('M244 618 Q222 642 200 664', 9870, 180, 3.6))
  wingR.nib = 2

  return [mainHeart, innerHeart, shaft, wingL, wingR]
}

function strokePointAtTime(stroke, ts, t) {
  if (!ts || !ts.length || t < ts[0] || t > ts[ts.length - 1]) return null
  let lo = 0, hi = ts.length - 1
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (ts[m] <= t) lo = m
    else hi = m
  }
  const u = (t - ts[lo]) / Math.max(0.001, ts[hi] - ts[lo])
  const a = stroke.points[lo], b = stroke.points[hi]
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]
}

function easeInOut(u) {
  const k = Math.max(0, Math.min(1, u))
  return k * k * (3 - 2 * k)
}

function renderWithCamera(c, dt, camZoom, camX, camY, uniformScale) {
  const screen = ctx
  const origSet = c.setTransform.bind(c)
  const sx = uniformScale || (c.canvas.width / W)
  const sy = uniformScale || (c.canvas.height / H)
  const halfW = (c.canvas.width / 2) / (sx * camZoom)
  const halfH = (c.canvas.height / 2) / (sy * camZoom)
  const fx = Math.max(halfW, Math.min(W - halfW, camX))
  const fy = Math.max(halfH, Math.min(H - halfH, camY))

  c.setTransform = (a, b, cc, d, e, f) => {
    const zx = (uniformScale ? uniformScale : a) * camZoom
    const zy = (uniformScale ? uniformScale : d) * camZoom
    if (!uniformScale && camZoom <= 1.0005) {
      origSet(a, b, cc, d, e, f)
      return
    }
    const cx = c.canvas.width / 2
    const cy = c.canvas.height / 2
    origSet(zx, 0, 0, zy, cx - fx * zx, cy - fy * zy)
  }
  ctx = c
  try {
    c.setTransform(sx, 0, 0, sy, 0, 0)
    render(dt)
  } finally {
    c.setTransform = origSet
    ctx = screen
  }
}

function drawInnerGuide(g, t, innerStroke) {
  if (t < 3.45 || t > 4.92) return
  const alpha = Math.min(1, (t - 3.45) / 0.20, (4.92 - t) / 0.22)
  if (alpha <= 0) return
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  const sx = g.canvas.width / W, sy = g.canvas.height / H
  g.globalAlpha = alpha * 0.72
  g.strokeStyle = '#fff5cc'
  g.lineWidth = 4.5
  g.setLineDash([14, 12])
  g.shadowColor = 'rgba(255, 224, 130, 0.8)'
  g.shadowBlur = 12
  g.beginPath()
  innerStroke.points.forEach((p, idx) => {
    const x = p[0] * sx, y = p[1] * sy
    if (idx === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  })
  g.stroke()
  g.restore()
}

function drawOverlayImg(g, img, alpha) {
  if (!img || alpha <= 0) return
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = Math.max(0, Math.min(1, alpha))
  g.drawImage(img, 0, 0, g.canvas.width, g.canvas.height)
  g.restore()
}

function drawTouchCursor(g, x, y, pressing) {
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  const r = pressing ? 27 : 33
  const grad = g.createRadialGradient(x, y, 4, x, y, r * 2.0)
  grad.addColorStop(0, pressing ? 'rgba(255, 236, 172, 0.90)' : 'rgba(255, 248, 225, 0.50)')
  grad.addColorStop(1, 'rgba(255, 220, 130, 0)')
  g.fillStyle = grad
  g.beginPath(); g.arc(x, y, r * 2.0, 0, tau); g.fill()
  g.strokeStyle = 'rgba(255, 252, 238, 0.95)'
  g.lineWidth = 3.5
  g.beginPath(); g.arc(x, y, r * 0.66, 0, tau); g.stroke()
  g.restore()
}

function drawCaption(g, t, end) {
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.textAlign = 'center'; g.textBaseline = 'middle'
  g.shadowColor = 'rgba(0, 22, 48, 0.78)'
  g.shadowBlur = 16; g.shadowOffsetY = 3

  const phases = [
    { t0: 0.15, t1: 2.55, text: '\u539f\u6765\u9c7c\u7fa4\u771f\u7684\u4f1a\u8ddf\u7740\u624b\u6307\u753b\u753b', y: 248, size: 46, color: '#fff9e6' },
    { t0: 2.75, t1: 4.90, text: '\u5185\u7f6e\u7075\u611f\u5e95\u7a3f\uff0c\u968f\u624b\u4e00\u63cf\u5c31\u597d\u770b', y: 268, size: 44, color: '#fff9e6' },
    { t0: 5.00, t1: 7.55, text: '\u591a\u6b3e\u9c7c\u7fa4\u548c\u6d77\u666f\uff0c\u4e00\u952e\u968f\u65f6\u6362', y: 268, size: 44, color: '#fff9e6' },
    { t0: 7.70, t1: 9.20, text: '\u4e00\u952e\u751f\u6210\u6709\u58f0\u52a8\u6001\u89c6\u9891\uff0c\u76f4\u63a5\u53d1\u7b14\u8bb0', y: 268, size: 44, color: '#fff9e6' },
    { t0: 9.35, t1: end - 0.15, text: '\u70b9\u89c6\u9891\u4e0b\u65b9\u5c0f\u5de5\u5177\uff0c\u753b\u4f60\u7684\u73bb\u7483\u6d77', y: 1185, size: 46, color: '#ffe6a3' }
  ]

  for (const p of phases) {
    if (t < p.t0 || t > p.t1) continue
    const a = Math.min(1, (t - p.t0) / 0.22, (p.t1 - t) / 0.22)
    g.globalAlpha = Math.max(0, a)
    g.fillStyle = p.color
    g.font = 'bold ' + p.size + 'px "Microsoft YaHei","PingFang SC",sans-serif'
    g.fillText(p.text, 540, p.y)
  }
  g.restore()
}

function loadImg(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

window.renderGlassHeartPromo = async (uiData) => {
  const uiStudio = await loadImg(uiData.studio)
  const uiIdea = await loadImg(uiData.idea)
  const uiStyles = await loadImg(uiData.styles)
  const uiResult = await loadImg(uiData.result)
  const pos = uiData.pos

  exporting = true
  time = 24
  demo = false
  done = true
  glass = true
  applyStyle(0)
  idleFish()
  openingFish = free.map(f => ({ ...f }))
  strokes = buildGlassHeartStrokes()
  populate('process')

  const start = time
  const timings = [
    [0.04, 1.80], // 0: main giant heart
    [3.65, 4.65], // 1: inner nested heart along 灵感 guide
    [9.30, 9.68], // 2: arrow shaft ↓
    [9.69, 9.87], // 3: arrow left wing
    [9.87, 10.05] // 4: arrow right wing
  ]
  replaySounds = strokes.map((s, idx) => {
    const [t0, t1] = timings[idx]
    const n = s.points.length
    return s.points.map((_, i) => t0 + (t1 - t0) * (i / Math.max(1, n - 1)))
  })
  replayStart = start + 0.04
  revealEnd = start + 10.05
  const end = 12.80
  replayEnd = start + end

  for (const f of school) {
    const idx = strokes.indexOf(f.stroke)
    if (idx < 0) continue
    const [t0, t1] = timings[idx]
    const frac = f.stroke.distance > 0 ? Math.max(0, Math.min(1, f.at / f.stroke.distance)) : 0
    f.reveal = start + t0 + (t1 - t0) * frac
    f.start = f.reveal + (f.from === undefined ? f.z * 0.09 : 0)
    if (idx === 0) f.duration *= 0.65
    if (idx >= 2) f.duration *= 0.58
  }

  const pcm = await tideAudio.mix(end, replaySounds)
  for (let i = 0; i < 36000; i++) pcm[pcm.length - 1 - i] *= i / 36000
  const track = await encodeTrack(pcm)

  const toScreen = (lx, ly) => [lx * (1080 / W), ly * (1920 / H)]
  let previous = 0
  let smoothCamX = 200, smoothCamY = 235
  const previews = {}
  const snapTimes = [
    { key: 'frame_macro', t: 0.95 },
    { key: 'frame_idea', t: 3.18 },
    { key: 'frame_trace', t: 4.10 },
    { key: 'frame_styles', t: 5.45 },
    { key: 'frame_sakura', t: 6.45 },
    { key: 'frame_result', t: 8.55 },
    { key: 'frame_arrow', t: 12.10 }
  ]

  const film = await nativeMovie((c, fraction) => {
    const t = fraction * end
    time = start + t

    // Style switches in phase 3 (5.00s -> 7.60s)
    if (t >= 5.75 && t < 6.35) {
      glass = false; paletteIndex = 0
    } else if (t >= 6.35 && t < 7.05) {
      glass = true; paletteIndex = 2
    } else {
      glass = true; paletteIndex = 0
    }

    // Macro cinematic camera tracking during 0.00s -> 2.65s
    let camZoom = 1, camX = 200, camY = 400
    const mainPos = strokePointAtTime(strokes[0], replaySounds[0], Math.min(t, 1.80))
    if (t < 2.65) {
      const targetX = mainPos ? mainPos[0] : 200
      const targetY = mainPos ? mainPos[1] : 326
      if (t < 0.06) { smoothCamX = targetX; smoothCamY = targetY }
      else {
        smoothCamX += (targetX - smoothCamX) * 0.20
        smoothCamY += (targetY - smoothCamY) * 0.20
      }
      if (t <= 1.55) {
        camZoom = 2.40 - 0.15 * (t / 1.55)
        camX = smoothCamX
        camY = smoothCamY
      } else {
        const u = easeInOut((t - 1.55) / 1.10)
        camZoom = 2.25 * (1 - u) + 1.0 * u
        camX = smoothCamX * (1 - u) + 200 * u
        camY = smoothCamY * (1 - u) + 400 * u
      }
    }

    const dt = Math.max(0, t - previous)
    previous = t
    renderWithCamera(c, dt, camZoom, camX, camY, 0)

    // Draw inner guide during 灵感 tracing
    drawInnerGuide(c, t, strokes[1])

    // Composite 100% REAL 0.4.5 DOM UI overlays!
    if (t >= 2.65 && t <= 7.80) {
      const a = Math.min(1, (t - 2.65) / 0.20, (7.80 - t) / 0.22)
      drawOverlayImg(c, uiStudio, a)
    }
    // Flash real 0.4.5 灵感 panel briefly (2.95s -> 3.50s)
    if (t >= 2.95 && t <= 3.50) {
      const a = Math.min(1, (t - 2.95) / 0.12, (3.50 - t) / 0.14)
      drawOverlayImg(c, uiIdea, a)
    }
    // Flash real 0.4.5 鱼群与海景 panel briefly (5.12s -> 5.75s)
    if (t >= 5.12 && t <= 5.75) {
      const a = Math.min(1, (t - 5.12) / 0.12, (5.75 - t) / 0.14)
      drawOverlayImg(c, uiStyles, a)
    }
    // Real 0.4.5 result sheet (7.82s -> 9.25s)
    if (t >= 7.82 && t <= 9.25) {
      const a = Math.min(1, (t - 7.82) / 0.18, (9.25 - t) / 0.22)
      drawOverlayImg(c, uiResult, a)
    }

    // Active touch cursor aligned to exact real 0.4.5 button centers
    let curPos = null, pressing = false
    if (t >= 0.04 && t <= 1.80 && mainPos) {
      const halfW = 200 / camZoom, halfH = 400 / camZoom
      const fx = Math.max(halfW, Math.min(W - halfW, camX))
      const fy = Math.max(halfH, Math.min(H - halfH, camY))
      curPos = [
        540 + (mainPos[0] - fx) * (1080 / W) * camZoom,
        960 + (mainPos[1] - fy) * (1920 / H) * camZoom
      ]
      pressing = true
    } else if (t >= 2.82 && t <= 3.05 && pos.idea) {
      curPos = pos.idea; pressing = true
    } else if (t >= 3.65 && t <= 4.65) {
      const p1 = strokePointAtTime(strokes[1], replaySounds[1], t)
      if (p1) { curPos = toScreen(p1[0], p1[1]); pressing = true }
    } else if (t >= 4.98 && t <= 5.18 && pos.tone) {
      curPos = pos.tone; pressing = true
    } else if (t >= 7.55 && t <= 7.80 && pos.finish) {
      curPos = pos.finish; pressing = true
    } else if (t >= 8.38 && t <= 8.85 && pos.share) {
      curPos = pos.share; pressing = true
    }

    if (curPos) drawTouchCursor(c, curPos[0], curPos[1], pressing)
    drawCaption(c, t, end)

    for (const st of snapTimes) {
      if (!previews[st.key] && t >= st.t) {
        previews[st.key] = c.canvas.toDataURL('image/jpeg', 0.88)
      }
    }
  }, end, track, () => {})

  // Render PURE 1200x1600 HD Cover: 85% unclosed giant warm-gold heart on sunlit Glass Sea, zoomed 3.85x
  glass = true
  paletteIndex = 0
  time = 40
  demo = false
  done = true
  idleFish()
  openingFish = free.map(f => ({ ...f }))
  const coverStroke = makeStroke(sampleHeartPoints(200, 345, 134, 7.6, 135, 0, 0.85, 40, 1750))
  coverStroke.nib = 2
  strokes = [coverStroke]
  populate('process')
  const cShift = replayStart - time - 0.04
  replayStart -= cShift
  revealEnd -= cShift
  for (const f of school) {
    f.reveal -= cShift
    f.start -= cShift
    f.duration *= 0.65
  }
  const targetT = (revealEnd - time) + 0.55
  for (let k = 0; k < 36; k++) {
    time += targetT / 36
    render(targetT / 36)
  }

  const coverTile = document.createElement('canvas')
  coverTile.width = 1200
  coverTile.height = 1600
  const cg = coverTile.getContext('2d')
  renderWithCamera(cg, 0, 1.0, 200, 345, 3.85)

  return {
    film: await readBlob(film),
    cover: coverTile.toDataURL('image/jpeg', 0.95),
    previews,
    duration: end
  }
}
