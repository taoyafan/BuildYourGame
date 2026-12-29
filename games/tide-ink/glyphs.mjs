import {readFileSync} from 'node:fs'

// GB 2312 一级 + 《通用规范汉字表》一级差集（Unicode 17.0 Unihan kTGH, 2013:0001–3500）。
const extra='丐偎冥匕匾卦叨叩叽吆咄咧咪唠唧啰嗦嘀嘹噩夭妃姊尬尴岖崛巅帷庵徙怡悖悴愕愣憔拗捺掰朦桦榄榕橄橘檐沐浏涮渲潇炫猬玷瑙璧瘾皓盹睐瞭祀祠禀禅笙筝箫簸缤缭缰翩聆肴胧臊芙茉莺薇蚓蚣蚪蚯蜈蜓蜻蝌蝙蝠螃蟀蟆蟋豚贻跛跤跷踱蹂躏铐铛雳霎馍馨鬓魅鲨鲫鳄鳍鹉鹦黯'
const root=new URL('node_modules/hanzi-writer-data/',import.meta.url)
const read=file=>readFileSync(new URL(file,root),'utf8')

// Keep both endpoints even for a tiny dot. Measure against the segment, not
// the infinite line, so that a hook folding back on itself survives.
function simplify(points,from,to,out,tolerance) {
  const [x,y]=points[from], [u,v]=points[to], dx=u-x, dy=v-y
  let far=tolerance*tolerance, split=-1
  for(let i=from+1;i<to;i++) {
    const px=points[i][0]-x, py=points[i][1]-y
    const t=Math.max(0,Math.min(1,(dx*px+dy*py)/(dx*dx+dy*dy||1)))
    const d=(px-t*dx)**2+(py-t*dy)**2
    if(d>far) {far=d;split=i}
  }
  if(split<0) out.push(points[to])
  else {
    simplify(points,from,split,out,tolerance)
    simplify(points,split,to,out,tolerance)
  }
}

function encode(ch) {
  const {medians,strokes}=JSON.parse(read(ch+'.json')), bytes=[]
  if(!medians.length||medians.length!==strokes.length) throw Error('缺少笔画：'+ch)
  for(const line of medians) {
    // Make Me a Hanzi: top left (0,900), bottom right (1024,-124).
    const points=line.map(([x,y])=>[x,900-y]), kept=[points[0]]
    simplify(points,0,points.length-1,kept,'一人想你平安暴富睡新年快乐上岸回'.includes(ch)?5:15)
    for(const [x,y] of kept) bytes.push(Math.round(x/8),Math.round(y/8))
    bytes[bytes.length-2]|=128
  }
  return Buffer.from(bytes).toString('base64')
}

export function glyphBanner() {
  const gb=new TextDecoder('gbk',{fatal:true})
  let chars=''
  for(let row=0xb0;row<=0xd7;row++) {
    const last=row===0xd7?0xf9:0xfe
    for(let col=0xa1;col<=last;col++) chars+=gb.decode(Uint8Array.of(row,col))
  }
  chars+=extra
  if(new Set(chars).size!==3874) throw Error('字库索引不完整')
  const data=Array.from(chars,encode).join('.')
  return `/*! Tide Ink stroke data — modified 2026-12-29 from hanzi-writer-data 2.0.1
via Make Me a Hanzi (Arphic PL KaitiM GB / UKai). Subset, median extraction,
Y inversion, polyline simplification and quantization. The complete modified
font below is freely available for copying, modification and redistribution
under the Arphic Public License, without warranty. Each indexed character is
one dot-separated Base64 record: pairs (x,y) in 1/128 em, x bit 7 ends a stroke.
ARPHICPL.TXT:
${read('ARPHICPL.TXT')}
*/
const inkChars='${chars}',inkStrokes='${data}'.split('.');
`
}
