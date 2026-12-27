import {createH264MP4Encoder} from 'h264-mp4-encoder'

export async function encodeCompact(draw,seconds,track,report) {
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
    return new Blob([enc.finalize()],{type:'video/mp4'})
  } finally { enc.delete() }
}
