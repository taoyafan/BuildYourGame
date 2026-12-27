// Appended only to the studio render, never to the player build.
const lettering=[
'M57 109 Q68 119 91 106 Q145 76 189 67',
'M137 27 C175 21 152 68 145 120 Q137 172 143 199',
'M147 91 Q110 158 62 174',
'M150 117 Q176 125 181 142',
'M209 78 Q202 159 207 181',
'M206 81 Q281 26 282 63 Q280 144 265 178 Q264 187 251 174',
'M208 117 Q234 100 253 101',
'M208 151 Q228 134 249 134',
'M208 179 Q228 162 257 165',
'M105 216 Q105 239 85 257',
'M129 213 C140 281 225 291 296 269 Q307 262 274 237',
'M189 202 Q198 222 216 230',
'M247 213 C303 178 321 196 329 225 L304 221',
'M129 355 Q145 367 124 399 Q86 456 45 477',
'M102 433 Q109 470 93 557 Q91 578 101 593',
'M210 334 Q236 334 214 382 Q189 430 163 448',
'M202 408 C225 395 273 371 294 386 Q313 397 253 431',
'M211 437 C239 449 234 521 222 574 Q217 613 178 557',
'M171 497 Q160 536 130 537 Q122 527 173 507',
'M265 482 Q317 481 329 529 L307 519']

function handLettering() {
  let ms=1000
  return lettering.map((d,i)=>{
    const p=document.createElementNS('http://www.w3.org/2000/svg','path')
    p.setAttribute('d',d)
    const length=p.getTotalLength(), steps=Math.ceil(length/5)
    const duration=140+length*2.65
    const points=Array.from({length:steps+1},(_,n)=>{
      const t=n/steps, v=.4*t+.3*(1-cos(PI*t))
      const {x,y}=p.getPointAtLength(length*v)
      return [200+(x-190)*1.09,394+(y-310)*.78,0,ms+duration*t]
    })
    ms+=duration+(i===12?370:i===17?255:86)
    return {...makeStroke(points),nib:1}
  })
}

function subtitle(c,t,end) {
  const opening=t<3.15
  const alpha=opening?Math.min(1,(3.15-t)/.38):Math.min(1,(t-end+5.1)/.32,(end-2-t)/.35)
  if(alpha<=0) return
  c.save()
  c.resetTransform()
  c.globalAlpha=alpha
  c.textAlign='center'
  c.shadowColor='#001736'
  c.shadowBlur=15
  c.shadowOffsetY=3
  c.fillStyle='#fff8e6'
  c.font='bold 57px "Microsoft YaHei"'
  c.fillText(opening?'有句话，想让小鱼替我说':'你想写给谁？',540,278)
  if(!opening) {
    c.fillStyle='#ffe1a1'
    c.font='bold 38px "Microsoft YaHei"'
    c.fillText('点开小工具，写给 TA',540,347)
  }
  c.restore()
}

window.renderPromo=async()=>{
  exporting=true
  time=24
  demo=false
  done=true
  idleFish()
  openingFish=free
  strokes=handLettering()
  populate('process')
  const start=time, end=replayEnd-start+1.1+2
  const pcm=await tideAudio.mix(end,replaySounds)
  for(let i=0;i<44100;i++) pcm[pcm.length-1-i]*=i/44100
  const track=await encodeTrack(pcm)
  const pictures={}
  function cover(name) {
    const tile=document.createElement('canvas')
    tile.width=1200
    tile.height=1600
    renderInto(tile.getContext('2d'),0)
    pictures[name]=tile.toDataURL('image/jpeg',.97)
  }
  let previous=0
  const film=await nativeMovie((c,fraction)=>{
    const t=fraction*end
    time=start+t
    renderInto(c,t-previous)
    previous=t
    if(!pictures.pen && t>=revealEnd-start-.12) cover('pen')
    if(!pictures.finish && t>=end-1.85) cover('finish')
    subtitle(c,t,end)
  },end,track,()=>{})
  return {...pictures,film:await readBlob(film)}
}
