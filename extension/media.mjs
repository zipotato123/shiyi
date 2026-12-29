import {jump,check} from './model.mjs'
import {scriptFrom,clean,parseCaptions,clock} from './transcript.mjs'

// The activeTab grant is scoped to the tab where the user invoked the popup.
export async function inTab(tabId,func,...args){
  const [{result}]=await chrome.scripting.executeScript({target:{tabId},func,args})
  return result
}
export async function inspect(tabId){
  const page=await inTab(tabId,()=>{
    if(!/^https?:$/.test(location.protocol))return null
    return {title:document.title,url:location.href,videos:Array.from(document.querySelectorAll('video'),video=>({
      position:Math.floor(video.currentTime||0),duration:video.duration||0,
      tracks:Array.from(video.textTracks,(track,index)=>({
        index,kind:track.kind,language:track.language,label:track.label,active:track.mode==='showing'
      })).filter(t=>['subtitles','captions'].includes(t.kind))
    }))}
  })
  return page && {...page,tabId}
}
export async function readTrack(page,video,track){
  const data=await inTab(page.tabId,async(url,index,id)=>{
    const v=document.querySelectorAll('video')[index]
    const tr=v?.textTracks[id]
    if(location.href!==url || !tr || !['subtitles','captions'].includes(tr.kind))return null
    const mode=tr.mode
    try{
      if(mode==='disabled')tr.mode='hidden'
      for(let i=0;i<50 && !tr.cues?.length;i++)await new Promise(r=>setTimeout(r,100))
      if(!tr.cues?.length || location.href!==url)return null
      if(tr.cues.length>20000)return 'limit'
      let size=0
      const items=[]
      for(const c of tr.cues){
        if(!c.text)continue
        size+=c.text.length
        if(size>1000000)return 'limit'
        items.push({start:Math.round(c.startTime*1000),end:Math.round(c.endTime*1000),text:c.text})
      }
      return items
    }finally{
      if(mode==='disabled' && tr.mode==='hidden')tr.mode=mode
    }
  },page.url,video,track)
  check(data!=='limit','字幕超过 2 万句或 100 万字，请拆分后导入')
  check(data?.length,'未读到字幕。请在播放器开启字幕后重新读取，或导入文件、使用本地转写。')
  return scriptFrom(data.map(c=>({...c,text:clean(c.text)})).filter(c=>c.text),'track',video)
}

export function bindPage(url,tabId){
  if(url && tabId)sessionStorage.setItem('video:'+url,String(tabId))
}
export async function seek(url,index,ms,player){
  if(player?.src){
    check(player.readyState>=1 && ms/1000<=player.duration,'媒体尚未就绪或时间超出长度，请核对原文件')
    player.currentTime=ms/1000
    check(Math.abs(player.currentTime-ms/1000)<.8,'媒体暂不支持此位置，检查文件或稍后再试')
    try{await player.play()}catch{}
    return
  }
  const tabId=Number(sessionStorage.getItem('video:'+url))
  if(tabId){
    try{
      const moved=await inTab(tabId,(url,index,seconds)=>{
        const v=document.querySelectorAll('video')[index]
        if(location.href!==url||!v||v.readyState<1||v.duration<seconds)return false
        if(!Array.from({length:v.seekable.length},(_,i)=>seconds>=v.seekable.start(i)&&seconds<=v.seekable.end(i)).some(Boolean))return false
        v.currentTime=seconds
        v.play().catch(()=>{})
        return Math.abs(v.currentTime-seconds)<.8
      },url,index,ms/1000)
      if(moved){
        await chrome.tabs.update(tabId,{active:true})
        return
      }
    }catch{/* The original tab can have navigated or closed. */}
  }
  const target=/^https?:\/\//i.test(url) && jump({url,seconds:Math.floor(ms/1000)})
  if(target){await chrome.tabs.create({url:target});return}
  throw Error(url?'原播放器未连接。请在原网页点拾遗 → 视频转文字，再从该资料库打开这份稿件。也可以复制时间。':'请选择对应的本地音视频文件，再点时间播放。')
}

async function post(path,code,signal,body,language='zh'){
  let res
  try{
    res=await fetch('http://127.0.0.1:17643/'+path,{method:'POST',mode:'cors',credentials:'omit',
      redirect:'error',cache:'no-store',signal,headers:{'X-Shiyi-Code':code,'X-Language':language,
        'Content-Type':'application/octet-stream'},body})
  }catch(e){
    if(signal.aborted)throw e
    throw Error('未连接转写助手。请解压 AI 包并启动 start.cmd，保持窗口打开，允许浏览器连接本机。')
  }
  const data=await res.json()
  check(res.ok,data.error||'转写助手未响应')
  return data
}
// Whisper can invent repeated sentences over long, nearly silent gaps.
// Keep a half-second of context and return offsets on the original clock.
export function* audibleSpans(samples){
  let first=-1,last=0
  for(let i=0;i<samples.length;i++){
    if(Math.abs(samples[i])<=10/32767)continue
    if(first>=0 && i-last>48000){
      yield [first,last+8000]
      first=-1
    }
    if(first<0)first=Math.max(0,i-8000)
    last=i+1
  }
  if(first>=0)yield [first,Math.min(samples.length,last+8000)]
}
export async function transcribe(source,code,language,signal,status,video=0,offset=0){
  check(/^[0-9a-f]{12}$/.test(code),'请输入本次助手窗口显示的 12 位连接码')
  check(source,'请关联本地文件、连接 B 站视频或先录制标签页音频')
  status('正在连接本机助手…')
  check((await post('pair',code,signal)).ready,'助手版本不兼容')
  const blob=typeof source==='function'?await source():source
  check(blob?.size,'没有读取到音频')
  status('正在提取音频…')
  const {slices}=await import('./audio.mjs')
  const cues=[]
  let audible=false
  for await(const {samples,start} of slices(blob,signal)){
    signal.throwIfAborted()
    for(const [from,to] of audibleSpans(samples)){
      const pcm=new Int16Array(Math.max(to-from,8000))
      for(let i=from;i<to;i++)pcm[i-from]=Math.round(Math.max(-1,Math.min(1,samples[i]))*32767)
      audible=true
      const base=offset+start*1000+Math.round(from/16)
      status('本机 Whisper 正在识别 '+clock(base)+' – '+clock(base+Math.ceil(pcm.length/16))+' · 已识别 '+cues.length+' 句')
      const {srt}=await post('speech',code,signal,pcm,language)
      if(srt?.trim())cues.push(...parseCaptions(srt,'ai',video,base).cues)
    }
  }
  check(audible,'音频几乎无声，请检查播放音量和共享音频选项')
  check(cues.length,'没有识别到语音，请检查语言和音量')
  return scriptFrom(cues,'ai',video)
}

// Capture only the user-selected browser tab. No video frames are stored or sent.
export async function recordTab(done,signal){
  const stream=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser'},audio:true,
    selfBrowserSurface:'exclude',systemAudio:'exclude',surfaceSwitching:'exclude'})
  const release=()=>stream.getTracks().forEach(t=>t.stop())
  try{
    signal.throwIfAborted()
    const [video]=stream.getVideoTracks()
    check(video?.getSettings().displaySurface==='browser' && stream.getAudioTracks().length,
      '请选择一个浏览器标签页，并勾选「同时分享标签页音频」')
    const recorder=new MediaRecorder(new MediaStream(stream.getAudioTracks()),{mimeType:'audio/webm;codecs=opus'})
    const chunks=[]
    const stop=()=>{if(recorder.state!=='inactive')recorder.stop();release()}
    const timer=setTimeout(stop,7200000)
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
    recorder.onstop=()=>{
      clearTimeout(timer)
      release()
      if(!signal.aborted)done(new Blob(chunks,{type:'audio/webm'}))
    }
    signal.addEventListener('abort',stop,{once:true})
    video.onended=stop
    recorder.start(1000)
    return stop
  }catch(err){release();throw err}
}
