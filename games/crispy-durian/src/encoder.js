import { Muxer, ArrayBufferTarget } from 'mp4-muxer'
import {createH264MP4Encoder} from 'h264-mp4-encoder'

async function encodeCompact(draw,seconds,track,report) {
  const width=720,height=1280,fps=24,count=Math.ceil(seconds*fps)
  const tile=document.createElement('canvas')
  tile.width=width
  tile.height=height
  const c=tile.getContext('2d',{alpha:false,willReadFrequently:true})
  const enc=await createH264MP4Encoder()
  try {
    Object.assign(enc,{width,height,frameRate:fps,speed:4,kbps:5000,groupOfPictures:fps*2})
    enc.initialize()
    if(track) {
      enc.addAudioTrack({codec:'aac',sampleRate:44100,numberOfChannels:1})
      track({addAudioChunk:chunk=>enc.addAudioChunk(chunk),addAudioChunkRaw:data=>enc.addAudioChunk(data)})
    }
    for(let i=0;i<count;i++) {
      draw(c,i/count)
      enc.addFrameCanvas(tile)
      report(i+1,count,width,height,fps,'兼容')
      if(i%2===0) await new Promise(resolve=>setTimeout(resolve,0))
    }
    report(0,1,0,0,0,'封装')
    return new Blob([enc.finalize()],{type:'video/mp4'})
  } finally { enc.delete() }
}

// In-process AAC-LC for WebViews without an AAC AudioEncoder. Timestamps are in samples.
let aacRuntime
async function encodeTrack(pcm) {
  if(!pcm) return null
  const frames=[]
  if(typeof AudioEncoder==='function' && typeof AudioData==='function') {
    let failed=false
    const encoder=new AudioEncoder({output:(chunk,meta)=>frames.push({chunk,meta}),error:()=>{failed=true}})
    try {
      encoder.configure({codec:'mp4a.40.2',numberOfChannels:1,sampleRate:44100,bitrate:96000})
      for(let i=0;i<pcm.length;i+=1024) {
        const data=pcm.subarray(i,i+1024)
        const a=new AudioData({format:'f32',sampleRate:44100,numberOfChannels:1,numberOfFrames:data.length,data,timestamp:Math.round(i*1e6/44100)})
        try {encoder.encode(a)} finally {a.close()}
      }
      await encoder.flush()
      if(!failed && frames.length && frames[0].meta?.decoderConfig?.description)
        return m=>frames.forEach(({chunk,meta})=>m.addAudioChunk(chunk,meta))
    } catch(_) {} finally {if(encoder.state!=='closed') encoder.close()}
  }
  const lib=aacRuntime || (aacRuntime=await createAac())
  const id=lib._init_encoder(1,44100,96000)
  if(!id) throw Error('AAC 初始化失败')
  try {
    const p=lib._get_encoder_extradata(id)
    const description=lib.HEAPU8.slice(p,p+lib._get_encoder_extradata_size(id))
    const size=lib._get_encoder_frame_size(id)
    const block=new Float32Array(size)
    const packets=[]
    function drain() {
      let n
      while((n=lib._receive_packet(id))>0) {
        const off=lib._get_encoded_data(id), pts=lib._get_encoded_pts(id)
        if(pts>=0) packets.push({data:lib.HEAPU8.slice(off,off+n),pts})
      }
    }
    for(let i=0;i<pcm.length;i+=size) {
      block.fill(0)
      block.set(pcm.subarray(i,i+size))
      const ptr=lib._get_encode_input_ptr(id,block.byteLength)
      if(!ptr) throw Error('音频缓冲区不足')
      lib.HEAPU8.set(new Uint8Array(block.buffer),ptr)
      if(lib._send_frame(id,i)<0) throw Error('音频编码失败')
      drain()
      if(i%(32*size)===0) await pause()
    }
    lib._flush_encoder_start(id)
    drain()
    if(!packets.length) throw Error('未生成声音')
    return m=>packets.forEach(({data,pts},i)=>m.addAudioChunkRaw(data,'key',
      Math.round(pts*1e6/44100),Math.round(size*1e6/44100),i?undefined:{decoderConfig:{description}}))
  } finally {lib._close_encoder(id)}
}

function mux(w,h,fps,track) {
  const m=new Muxer({audio:track?{codec:"aac",sampleRate:44100,numberOfChannels:1}:undefined,target:new ArrayBufferTarget(),video:{codec:'avc',width:w,height:h,frameRate:fps},
    fastStart:'in-memory',firstTimestampBehavior:'offset'})
  if(track) track(m)
  return m
}
const pause=()=>new Promise(resolve=>setTimeout(resolve,0))
async function nativeMovie(draw,seconds,track,report) {
  const width=1080,height=1920,fps=30
  const tile=document.createElement('canvas')
  tile.width=width
  tile.height=height
  const c=tile.getContext('2d',{alpha:false})
  const m=mux(width,height,fps,track)
  let error=null
  const encoder=new VideoEncoder({
    output:(chunk,meta)=>{try {m.addVideoChunk(chunk,meta)} catch(e) {error=e}},
    error:e=>{error=e}
  })
  try {
    encoder.configure({codec:'avc1.420028',width,height,framerate:fps,bitrate:9000000,
      avc:{format:'avc'},latencyMode:'realtime'})
    const count=Math.ceil(seconds*fps)
    for(let i=0;i<count;i++) {
      if(error) throw error
      draw(c,i/count)
      const frame=new VideoFrame(tile,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)})
      try { encoder.encode(frame,{keyFrame:i%(fps*2)===0}) } finally { frame.close() }
      report(i+1,count,width,height,fps,'原生')
      const queuedAt = performance.now()
      while(!error && encoder.encodeQueueSize>5) {
        if(performance.now()-queuedAt>5000) throw Error('视频编码超时')
        report(i+1,count,width,height,fps,'原生')
        await pause()
      }
      if(i%4===0) await pause()
    }
    await encoder.flush()
    if(error) throw error
    report(0,1,0,0,0,'封装')
    m.finalize()
    return new Blob([m.target.buffer],{type:'video/mp4'})
  } finally { if(encoder.state!=='closed') encoder.close() }
}

async function encodeMovie(prepare,seconds,pcm,report,check) {
  report(0,1,0,0,0,'编码音频')
  const track=await encodeTrack(pcm)
  check()
  if(typeof VideoEncoder==='function' && typeof VideoFrame==='function') {
    try {
      return await nativeMovie(prepare(),seconds,track,report)
    } catch(err) {
      check()
      console.warn('原生编码不可用，切换兼容模式',err)
    }
  }
  return encodeCompact(prepare(),seconds,track,report)
}
