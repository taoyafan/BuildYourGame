// Handwritten paths: xy pairs, blank = lift pen. Caps span y=1…9,
// lowercase starts at 4 and descenders reach c (12).
const letterPaths={
  0:'41221317283959687773625141',
  1:'234149', 2:'13213151627374651979', 3:'12214161726445657769592918',
  4:'411676 6369', 5:'7111143454657778693918',
  6:'615132231517293959687665442516', 7:'11715539',
  8:'4122121324456677685939281726456473725141', 9:'7465563615132141617376684939',
  A:'194179 2666', B:'1119 11416172644515556678694919',
  C:'72613122141628396978', D:'1119 1141627377684919',
  E:'1119 1171 1565 1979', F:'1119 1171 1565', G:'726131221416283969787545',
  H:'1119 7179 1575', I:'2161 4149 2969', J:'2171 6168492918',
  K:'1119 7116 3579', L:'111979', M:'1911477179', N:'19117971',
  O:'4131221416283959687674625141', P:'1119 115172746515', Q:'4131221416283959687674625141 577a',
  R:'1119 115172746515 4579', S:'72613112132455667768592918',
  T:'1171 4149', U:'1116283959687671', V:'114971', W:'0129456981',
  X:'1179 7119', Y:'114571 4549', Z:'11711979',
  a:'655434151829495867 6469', b:'1119 16254464757869492818',
  c:'756434251618296978', d:'655434151829495867 6169',
  e:'1676655434151728395968', f:'72514239 1464',
  g:'655434151829495867 646b5c3c2b', h:'1119 1625446579',
  i:'4449 4142', j:'545a4c2c1b 5152', k:'1119 6417 3669',
  l:'414859', m:'0409 0614344549 4664748589', n:'1419 162544647579',
  o:'4425161829596876655444', p:'141c 16254464757869492818',
  q:'655434151829495867 646c', r:'2429 26355464',
  s:'6554341525466768593918', t:'42485968 2464',
  u:'141829495867 6469', v:'144974', w:'0429466984',
  x:'1469 6419', y:'1449 743b2c1c', z:'14741979',
  '❤':'43321102041549758482715243',
  '☆':'4154846679471926043441', '+':'4248 1575', '-':'1575',
  '!':'4146 4849', '?':'1321516273644546 4849', '.':'4849', ',':'483a',
  '&':'78592614122341525345161729395875', '∞':'4554637485766756453423140516273645'
}

function traceLetter(ch) {
  const size=128, tile=document.createElement('canvas')
  tile.width=tile.height=size
  const g=tile.getContext('2d')
  g.font='106px "KaiTi","STKaiti","PingFang SC","Microsoft YaHei",serif'
  g.textAlign='center'
  g.textBaseline='middle'
  g.fillText(ch,64,64)
  const pixels=g.getImageData(0,0,size,size).data
  const mask=new Uint8Array(size*size)
  for(let i=0;i<mask.length;i++) mask[i]=pixels[4*i+3]>100
  const paths=traceMask(thinMask(mask,size,size),size,size,3)
  const compare=([x,y],[u,v])=>y-v||x-u
  for(const p of paths) if(compare(p[0],p[p.length-1])>0) p.reverse()
  return paths.sort((a,b)=>compare(a[0],b[0]))
}

function letterGlyph(ch) {
  const index=inkChars.indexOf(ch)
  if(index>=0) {
    const bytes=atob(inkStrokes[index]), paths=[]
    let stroke=[]
    for(let i=0;i<bytes.length;i+=2) {
      const x=bytes.charCodeAt(i)
      stroke.push([x&127,bytes.charCodeAt(i+1)])
      if(x&128) {paths.push(stroke);stroke=[]}
    }
    return {paths,width:128}
  }
  if(/[♡♥❣💖💕💗💛💙🧡💚💜💓💞🩷🤍🖤💘💝]/u.test(ch)) ch='❤'
  if(/[⭐★]/.test(ch)) ch='☆'
  const spec=letterPaths[ch]
  if(!spec) return {paths:traceLetter(ch),width:128}
  const width=/[il1!.,]/.test(ch)?52:/[❤☆∞]/.test(ch)?128:92
  const paths=spec.split(' ').map(s=>s.match(/../g).map(pair=>[
    width/2+(Number(pair[0])-4)*(width===128?14:11),
    7+parseInt(pair[1],16)*10
  ]))
  return {paths,width}
}

// Orientation, pen, inter-cell gap and outer margin, in 1/128 em.
const letterPresets={
  想你:[true,1,8,4], '2027':[false,1,2,2], 平安:[true,1,12,6],
  暴富:[true,0,9,2], 睡:[false,0,0,1], 新年快乐:[false,0,10,3], 上岸:[true,1,6,6]
}

function textLayout(text,orientation='auto') {
  const normalized=text.replace(/[！-～]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).replace(/[\ufe0e\ufe0f]/g,'').trim()
  const rawLines=normalized.split(/\s+/).filter(Boolean)
  const allChars=Array.from(rawLines.join('')).slice(0,12)
  if(!allChars.length) return {paths:[],w:128,h:128,nib:0,vertical:false}
  const word=allChars.join(''), preset=letterPresets[word]
  const western=/[a-z0-9]/i.test(word)
  const hasManualSplit=rawLines.length>1
  const vertical=orientation==='auto'?(preset?preset[0]:!hasManualSplit&&!western&&allChars.length>1&&allChars.length<=3):orientation==='vertical'
  const gap=preset?preset[2]:western?4:10, margin=preset?preset[3]:6
  let lineChars=[]
  if(hasManualSplit) {
    let left=12
    for(const seg of rawLines) {
      if(left<=0) break
      const arr=Array.from(seg).slice(0,left)
      if(arr.length) {lineChars.push(arr);left-=arr.length}
    }
  } else if(!vertical) {
    const mixed=word.match(/^([a-z0-9]+)[\u3400-\u9fff]+$|^([\u3400-\u9fff]+)[a-z0-9]+$/i)
    const split=mixed?(mixed[1]||mixed[2]).length:(allChars.length>=6||(!western&&allChars.length>=4))?Math.ceil(allChars.length/2):0
    lineChars=split?[allChars.slice(0,split),allChars.slice(split)]:[allChars]
  } else {
    lineChars=[allChars]
  }
  const groups=lineChars.map(row=>row.map(letterGlyph))
  const paths=[]
  let density=0, w, h
  if(vertical) {
    const cols=groups.length
    const maxLen=Math.max(...groups.map(col=>col.length))
    w=cols*(128+gap)-gap+2*margin
    h=maxLen*(128+gap)-gap+2*margin
    groups.forEach((col,ci)=>{
      const cx=margin+(cols-1-ci)*(128+gap)
      const colH=col.length*(128+gap)-gap
      const startY=(h-colH)/2
      col.forEach((glyph,j)=>{
        const ox=cx+(128-glyph.width)/2, oy=startY+j*(128+gap)
        for(const p of glyph.paths) paths.push(p.map(([u,v])=>[ox+u,oy+v]))
        density=Math.max(density,glyph.paths.length)
      })
    })
  } else {
    const widths=groups.map(row=>row.reduce((acc,g)=>acc+g.width+gap,-gap))
    w=Math.max(...widths)+2*margin
    h=groups.length*(128+gap)-gap+2*margin
    groups.forEach((row,i)=>{
      let x=(w-widths[i])/2
      row.forEach(glyph=>{
        const ox=x, oy=margin+i*(128+gap)
        for(const p of glyph.paths) paths.push(p.map(([u,v])=>[ox+u,oy+v]))
        density=Math.max(density,glyph.paths.length)
        x+=glyph.width+gap
      })
    })
  }
  const scale=Math.min(328/w,480/h)
  const nib=preset&&vertical===preset[0]?preset[1]:density<=3&&scale>1.8?2:density<=7*scale&&scale>=.8?1:0
  return {paths,w,h,nib,vertical}
}
