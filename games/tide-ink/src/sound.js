// The live mixer and offline export share the same buffers, levels and stroke events.
const tideAudio=(()=>{
  let ac,live,ready,timer,play,wet=true,score=true,lastBubble=-1
  const buffers=[]
  function mixer(c) {
    const out=c.createDynamicsCompressor()
    out.threshold.value=-9
    out.knee.value=8
    out.ratio.value=6
    out.connect(c.destination)
    function gain(v,dest=out) {
      const g=c.createGain()
      g.gain.value=v
      g.connect(dest)
      return g
    }
    const music=gain(score?1.25:0),effects=gain(wet?1:0)
    const brush=gain(0,effects), filter=c.createBiquadFilter()
    filter.frequency.value=1650
    filter.connect(brush)
    function loop(buffer,dest,rate) {
      const s=c.createBufferSource()
      s.buffer=buffer
      s.loop=true
      s.playbackRate.value=rate
      s.connect(dest)
      s.start()
      return s
    }
    loop(buffers[1],music,1)
    const stream=loop(buffers[0],filter,1)
    const wash=c.createBiquadFilter()
    wash.frequency.value=720
    wash.connect(gain(.12,effects))
    loop(buffers[0],wash,.5)
    function drop(t,small=false,dest=effects) {
      const o=c.createOscillator(),g=gain(0,dest)
      const hz=small?650:395
      o.frequency.setValueAtTime(hz,t)
      o.frequency.exponentialRampToValueAtTime(hz*1.68,t+.09)
      g.gain.setValueAtTime(0,t)
      g.gain.linearRampToValueAtTime(small ? .025 : .038,t+.009)
      g.gain.exponentialRampToValueAtTime(.0001,t+.16)
      o.connect(g)
      o.onended=()=>g.disconnect()
      o.start(t)
      o.stop(t+.17)
    }
    function ripple(t,dest=effects) {
      const g=gain(0,dest)
      const water=c.createBiquadFilter()
      water.type='bandpass'
      water.frequency.setValueAtTime(1350,t)
      water.frequency.exponentialRampToValueAtTime(410,t+.3)
      water.connect(g)
      const source=c.createBufferSource()
      source.buffer=buffers[0]
      source.playbackRate.value=.68
      source.connect(water)
      g.gain.setValueAtTime(0,t)
      g.gain.linearRampToValueAtTime(.19,t+.025)
      g.gain.exponentialRampToValueAtTime(.0001,t+.34)
      source.start(t)
      source.stop(t+.36)
      source.onended=()=>g.disconnect()
    }
    function sequence(lines) {
      const bus=gain(1,effects), envelope=gain(0,bus)
      const bed=loop(buffers[0],envelope,.94)
      let prev=-1
      const base=c.currentTime
      for(const points of lines) {
        const t=base+points[0],end=base+points[points.length-1]
        if(t-prev>.075) {drop(t,false,bus);ripple(end,bus);prev=t}
        envelope.gain.setTargetAtTime(.48,t,.025)
        for(let at=t+.3;at<end;at+=.63) drop(at,true,bus)
        envelope.gain.setTargetAtTime(0,end+.035,.075)
      }
      return ()=>{bus.gain.value=0;bed.stop();bus.disconnect()}
    }
    return {music,effects,brush,filter,stream,drop,ripple,sequence}
  }
  function start() {
    try {
      if(!ac) {
        ac=new (window.AudioContext||window.webkitAudioContext)()
        ready=Promise.all(tracks.map((track,i)=>new Promise((resolve,reject)=>{
          ac.decodeAudioData(Uint8Array.from(atob(track),ch=>ch.charCodeAt(0)).buffer,b=>{buffers[i]=b;resolve()},reject)
        }))).then(()=>{live=mixer(ac)}).catch(()=>{})
      }
      if(ac.state!=='running') ac.resume().catch(()=>{})
    } catch(_) {}
  }
  function stop() {
    clearTimeout(timer)
    if(live) live.brush.gain.setTargetAtTime(0,ac.currentTime,.085)
  }
  function stroke(speed) {
    if(!live || !wet) return
    const t=ac.currentTime,v=Math.min(1,speed/750)
    live.filter.frequency.setTargetAtTime(1050+v*1650,t,.09)
    live.brush.gain.setTargetAtTime(.38+v*.44,t,.035)
    live.stream.playbackRate.setTargetAtTime(.72+v*.39,t,.08)
    clearTimeout(timer)
    timer=setTimeout(stop,100)
    if(t-lastBubble>.4 && Math.random()<.19) {live.drop(t,true);lastBubble=t}
  }
  function cancel(){if(play) play();play=null}
  document.addEventListener('pointerdown',start,true)
  document.addEventListener('click',start,true)
  document.addEventListener('visibilitychange',()=>{
    stop()
    if(!ac) return
    if(document.hidden) ac.suspend().catch(()=>{})
    else start()
  })
  document.getElementById('water').onclick=e=>{
    wet=!wet
    e.currentTarget.setAttribute('aria-pressed',String(wet))
    if(live) live.effects.gain.setTargetAtTime(wet?1:0,ac.currentTime,.03)
    if(wet) stroke(120)
    else stop()
  }
  document.getElementById('music').onclick=e=>{
    score=!score
    e.currentTarget.setAttribute('aria-pressed',String(score))
    if(live) live.music.gain.setTargetAtTime(score?1.25:0,ac.currentTime,.16)
  }
  async function mix(seconds,lines) {
    if(!score && !wet) return null
    await ready
    if(!live) throw Error('音源未加载，请重新打开后再试')
    const c=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,Math.ceil(seconds*44100),44100)
    const audio=mixer(c)
    if(wet && lines.length) audio.sequence(lines)
    const data=(await c.startRendering()).getChannelData(0)
    for(let i=0;i<Math.min(5000,data.length);i++) data[data.length-1-i]*=i/5000
    return data
  }
  return {start,stop,stroke,mix,cancel,lift:()=>live?.ripple(ac.currentTime),drop:()=>live?.drop(ac.currentTime),replay:lines=>{
    cancel()
    if(live && wet) play=live.sequence(lines)
  }}
})()
