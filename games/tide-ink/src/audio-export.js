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
