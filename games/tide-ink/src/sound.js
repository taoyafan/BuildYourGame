// Audio starts only inside a user gesture. A missing audio backend never blocks drawing.
const tideAudio = (() => {
  let ac, brush, music, filter, stream, moving, lastBubble = -1
  let wet = true, score = true
  const button = id => document.getElementById(id)
  function gain(value) {
    const g = ac.createGain()
    g.gain.value = value
    g.connect(ac.destination)
    return g
  }
  function start() {
    try {
      if (!ac) {
        const Engine = window.AudioContext || window.webkitAudioContext
        if (!Engine) return
        ac = new Engine()
        brush = gain(0)
        music = gain(score ? .46 : 0)
        filter = ac.createBiquadFilter()
        filter.frequency.value = 1600
        filter.Q.value = -.8
        filter.connect(brush)
        tracks.forEach((track,i) => {
          const bytes = Uint8Array.from(atob(track), ch => ch.charCodeAt(0))
          ac.decodeAudioData(bytes.buffer, buffer => {
            const src = ac.createBufferSource()
            src.buffer = buffer
            src.loop = true
            src.connect(i ? music : filter)
            if (!i) stream = src
            src.start()
          }, () => {button(i ? 'music':'water').disabled = true})
        })
      }
      if (ac.state !== 'running') ac.resume().catch(()=>{})
    } catch (_) { return }
  }
  function stop() {
    clearTimeout(moving)
    if (brush) brush.gain.setTargetAtTime(0, ac.currentTime, .085)
  }
  function stroke(speed) {
    if (!ac || !wet || !brush) return
    const t = ac.currentTime, v = Math.min(1,speed/750)
    filter.frequency.setTargetAtTime(1050+v*1650,t,.09)
    brush.gain.setTargetAtTime(.38+v*.44,t,.035)
    if (stream) stream.playbackRate.setTargetAtTime(.72+v*.39,t,.08)
    clearTimeout(moving)
    moving=setTimeout(stop,100)
    if (t-lastBubble>.36 && Math.random()<.19) {
      lastBubble=t
      const o=ac.createOscillator(), g=gain(0), base=440+Math.random()*340
      o.frequency.setValueAtTime(base,t)
      o.frequency.exponentialRampToValueAtTime(base*1.65,t+.09)
      g.gain.linearRampToValueAtTime(.032,t+.009)
      g.gain.exponentialRampToValueAtTime(.0001,t+.14)
      o.connect(g)
      o.onended=()=>g.disconnect()
      o.start(t)
      o.stop(t+.15)
    }
  }
  document.addEventListener('pointerdown',start,true)
  document.addEventListener('click',start,true)
  button('water').onclick=()=>{
    start()
    wet=!wet
    button('water').setAttribute('aria-pressed',String(wet))
    if (!wet) stop()
    else stroke(120)
  }
  button('music').onclick=()=>{
    start()
    if (!music) return
    score=!score
    music.gain.setTargetAtTime(score ? .46 : 0,ac.currentTime,.28)
    button('music').setAttribute('aria-pressed',String(score))
  }
  document.addEventListener('visibilitychange',()=>{
    stop()
    if (!ac) return
    if (document.hidden) ac.suspend().catch(()=>{})
    else if (score) start()
  })
  return {start,stop,stroke}
})()
