import {check} from './model.mjs'
import {ALL_FORMATS,Input,BlobSource,AudioBufferSink} from './demux.mjs'

const span=120,limit=7200
const durationError='请选择 0.5 秒至 2 小时的音视频'
async function convert(mono,length){
  const ctx=new OfflineAudioContext(1,Math.max(8000,Math.round(length*16000/mono.sampleRate)),16000)
  const source=ctx.createBufferSource()
  source.buffer=mono
  source.connect(ctx.destination)
  source.start()
  return (await ctx.startRendering()).getChannelData(0)
}

// Place decoded frames on the input timeline. Gaps remain silent, so a late
// audio track or a dropped packet does not shift all subsequent captions.
export async function* slices(blob,signal){
  const input=new Input({source:new BlobSource(blob),formats:ALL_FORMATS})
  let track
  try{
    try{track=await input.getPrimaryAudioTrack()}catch{}
    if(!track || !await track.canDecode()){
      check(blob.size<=64*1024*1024,'未找到可解码的音轨，请尝试 MP4/AAC、WebM/Opus 或导入字幕。')
      let buffer
      try{buffer=await new OfflineAudioContext(1,1,16000).decodeAudioData(await blob.arrayBuffer())}
      catch{throw Error('当前浏览器无法解码音轨，请检查文件格式。')}
      check(buffer.duration>=.5&&buffer.duration<=limit,durationError)
      const data=new Float32Array(buffer.length)
      for(let i=0;i<buffer.numberOfChannels;i++){
        const samples=buffer.getChannelData(i)
        for(let j=0;j<data.length;j++)data[j]+=samples[j]/buffer.numberOfChannels
      }
      for(let i=0;i<data.length;i+=span*16000)
        yield {start:i/16000,samples:data.subarray(i,i+span*16000)}
      return
    }
    const duration=await track.getDurationFromMetadata()
    check(!duration||duration<=limit+.1,durationError)
    let mono,rate,start=0,used=0
    for await(const {buffer,timestamp} of new AudioBufferSink(track).buffers()){
      signal.throwIfAborted()
      rate??=buffer.sampleRate
      check(rate===buffer.sampleRate&&rate<=192000,'音频采样率不支持或在播放中发生变化')
      const pos=Math.round(timestamp*rate)
      check(Number.isSafeInteger(pos)&&pos+buffer.length<=(limit+.1)*rate,durationError)
      let i=Math.max(0,start*rate-pos)
      while(i<buffer.length && start<limit){
        const at=pos+i-start*rate
        if(at>=rate*span){
          if(used)yield {start,samples:await convert(mono,used)}
          used=0
          mono=null
          start+=span
          continue
        }
        mono??=new AudioBuffer({numberOfChannels:1,length:span*rate,sampleRate:rate})
        const out=mono.getChannelData(0),n=Math.min(buffer.length-i,out.length-at)
        for(let c=0;c<buffer.numberOfChannels;c++){
          const channel=buffer.getChannelData(c)
          for(let j=0;j<n;j++)out[at+j]+=channel[i+j]/buffer.numberOfChannels
        }
        used=Math.max(used,at+n)
        i+=n
      }
    }
    check(start||used>=rate*.5,durationError)
    if(used)yield {start,samples:await convert(mono,used)}
  }finally{input.dispose()}
}
