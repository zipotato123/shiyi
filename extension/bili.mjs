import {check} from './model.mjs'
import {inspect,inTab} from './media.mjs'
import {clock} from './transcript.mjs'

export function biliLink(raw){
  if(!URL.canParse(raw))return ''
  const url=new URL(raw)
  const path=url.pathname.match(/^\/video\/(BV[a-zA-Z0-9]{10}|av\d+)\/?$/)
  if(!path||url.origin!=='https://www.bilibili.com'||url.username||url.password)return ''
  const part=url.searchParams.get('p')
  if(part!==null&&!/^[1-9]\d{0,5}$/.test(part))return ''
  return url.origin+'/video/'+path[1]+'/'+(part?'?p='+part:'')
}

export async function connectBili(raw,signal){
  const short=raw.match(/^https:\/\/b23\.tv\/[a-zA-Z0-9]+(?=[?#]|$)/)?.[0]
  const link=biliLink(raw)||short
  check(link,'请粘贴 B 站视频网址或 b23.tv 短链。其他网站请从视频页的拾遗图标进入。')
  const ok=await chrome.permissions.request({origins:['https://www.bilibili.com/*']})
  check(ok,'未授权连接。也可自行打开视频，再点工具栏拾遗 → 视频转文字。')
  signal.throwIfAborted()
  const home=await chrome.tabs.getCurrent()
  const tab=await chrome.tabs.create({url:link,active:true})
  try{
    for(let i=0;i<60;i++){
      await new Promise(r=>setTimeout(r,500))
      signal.throwIfAborted()
      const page=await inspect(tab.id).catch(()=>null)
      if(!page||!biliLink(page.url)||(!short&&biliLink(page.url)!==link)||!page.videos[0]?.duration)continue
      await inTab(tab.id,url=>{if(location.href===url)document.querySelector('video')?.pause()},page.url)
      return page
    }
    throw Error('未找到可播放的视频，请检查 B 站页面、网络或登录状态后重试。')
  }finally{
    if(!signal.aborted && (await chrome.tabs.get(tab.id).catch(()=>null))?.active)
      await chrome.tabs.update(home.id,{active:true})
  }
}

// Runs in the extension's isolated world on the selected tab only.
function capturePlayer(url,index,name){
  const port=chrome.runtime.connect({name})
  const v=document.querySelectorAll('video')[index]
  let rec,stream,timer,finished=false,complete=false,sending=Promise.resolve(),source
  const send=msg=>{try{port.postMessage(msg)}catch{cleanup()}}
  function cleanup(){
    if(finished)return
    finished=true
    clearInterval(timer)
    v?.removeEventListener('ended',end)
    v?.removeEventListener('seeking',moved)
    v?.removeEventListener('playing',playing)
    v?.removeEventListener('pause',pause)
    v?.removeEventListener('waiting',pause)
    if(rec?.state==='paused')rec.stop()
    if(rec?.state==='recording')rec.stop()
    stream?.getTracks().forEach(t=>t.stop())
    if(v && v.currentSrc===source && !v.ended)v.pause()
  }
  function fail(error){if(!finished){cleanup();send({error})}}
  function moved(){fail('播放位置改变，请重新转写，期间不要拖动进度条。')}
  function playing(){
    if(rec.state==='inactive')rec.start(2000)
    else if(rec.state==='paused')rec.resume()
  }
  function pause(){if(rec.state==='recording')rec.pause()}
  function end(){
    if(finished)return
    complete=true
    cleanup()
    // The final dataavailable precedes the stop event.
  }
  port.onDisconnect.addListener(cleanup)
  port.onMessage.addListener(msg=>{
    if(msg.stop && rec && rec.state!=='inactive')end()
  })
  async function start(){
    if(!v||location.href!==url||!v.duration||v.duration>7200)
      return fail('请重新连接原视频，单次播放需在 2 小时以内。')
    source=v.currentSrc
    v.pause()
    v.playbackRate=1
    if(v.currentTime>0 || v.ended){
      v.currentTime=0
      for(let i=0;i<100 && v.seeking;i++)await new Promise(r=>setTimeout(r,100))
    }
    if(finished)return
    if(v.seeking || v.currentTime>.25)return moved()
    stream=v.captureStream()
    const tracks=stream.getAudioTracks()
    if(!tracks.length)return fail('播放器未提供音轨，请改用「录制标签页音频」。')
    rec=new MediaRecorder(new MediaStream(tracks),{mimeType:'audio/webm;codecs=opus'})
    rec.ondataavailable=e=>{
      if(e.data.size)sending=sending.then(async()=>{
        const bytes=new Uint8Array(await e.data.arrayBuffer())
        for(let i=0;i<bytes.length;i+=24576)
          send({chunk:btoa(String.fromCharCode(...bytes.subarray(i,i+24576)))})
      })
    }
    rec.onstop=()=>sending.then(()=>send(v.ended||complete?{done:true}:{error:'音轨中断，请检查原播放器。'}))
    rec.onerror=()=>fail('无法录制，请改用「录制标签页音频」。')
    const duration=v.duration
    let last=0,idle=0
    v.addEventListener('playing',playing)
    v.addEventListener('pause',pause)
    v.addEventListener('waiting',pause)
    v.addEventListener('ended',end)
    v.addEventListener('seeking',moved)
    timer=setInterval(()=>{
      if(v.ended)return end()
      if(location.href!==url||source!==v.currentSrc||!v.isConnected||v.playbackRate!==1)
        return fail('视频或倍速已改变，请重新连接。')
      idle=v.currentTime===last?idle+1:0
      if(idle>120)return fail('播放暂停超过一分钟，请检查播放器后重试。')
      last=v.currentTime
      send({position:last,duration,paused:v.paused})
    },500)
    try{await v.play()}catch{send({position:0,duration,paused:true})}
  }
  start().catch(()=>fail('播放器无法分享音轨，请改用「录制标签页音频」。'))
}

// Disconnecting the library cancels capture, even if the dialog was closed mid-playback.
export function recordBili(page,index,signal,status,onReady){
  check(biliLink(page.url),'请先连接 B 站视频')
  signal.throwIfAborted()
  return new Promise((resolve,reject)=>{
    const name=crypto.randomUUID(),chunks=[]
    let port,prompted=false
    const timeout=setTimeout(()=>finish(Error('未连接播放器，请重新检测。')),18000)
    const abort=()=>finish(signal.reason)
    function finish(error){
      clearTimeout(timeout)
      chrome.runtime.onConnect.removeListener(connected)
      signal.removeEventListener('abort',abort)
      port?.disconnect()
      if(error)reject(error)
      else resolve(new Blob(chunks,{type:'audio/webm'}))
    }
    function connected(p){
      if(p.name!==name||p.sender?.tab?.id!==page.tabId||port)return
      clearTimeout(timeout)
      port=p
      p.onDisconnect.addListener(()=>finish(Error('原视频已关闭或切换，请重新连接。')))
      p.onMessage.addListener(msg=>{
        if(msg.error)return finish(Error(msg.error))
        if(msg.done)return finish()
        if(msg.paused&&!prompted){
          prompted=true
          chrome.tabs.update(page.tabId,{active:true}).catch(()=>{})
        }
        if(msg.chunk)chunks.push(Uint8Array.from(atob(msg.chunk),c=>c.charCodeAt(0)))
        else{
          if(onReady&&msg.position>=1){
            onReady(()=>p.postMessage({stop:true}))
            onReady=null
          }
          status((msg.paused?'请到 B 站标签页继续播放 · ':'正在读取播放音轨 · ')+
            clock(msg.position*1000)+' / '+clock(msg.duration*1000)+' · 请保持原速，不要切换视频')
        }
      })
    }
    signal.addEventListener('abort',abort,{once:true})
    chrome.runtime.onConnect.addListener(connected)
    inTab(page.tabId,capturePlayer,page.url,index,name).catch(()=>finish(Error('未能访问播放器，请重新连接。')))
  })
}
