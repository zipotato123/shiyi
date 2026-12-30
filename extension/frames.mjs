import {check} from './model.mjs'
import {inTab} from './media.mjs'
import {clock} from './transcript.mjs'
import {cardRows,consolidate,tableScript} from './compare.mjs'

// Executed only on the connected player's tab. No page overlays or cookies.
export async function sampleFrame(url,index,time){
  const v=document.querySelectorAll('video')[index]
  if(location.href!==url||!v||!Number.isFinite(v.duration)||!v.duration)return {error:'原视频已切换或无法定位'}
  v.pause()
  if(time<0)return {duration:v.duration,position:v.currentTime}
  try{
    v.currentTime=time
    for(let n=0;n<100&&(v.seeking||v.readyState<2);n++)await new Promise(r=>setTimeout(r,50))
    if(location.href!==url||!v.isConnected)return {error:'原视频已切换'}
    if(v.seeking||v.readyState<2||Math.abs(v.currentTime-time)>.8)return {skip:true}
    const canvas=document.createElement('canvas')
    canvas.width=Math.min(1600,Math.max(960,v.videoWidth))
    canvas.height=Math.round(canvas.width*v.videoHeight/v.videoWidth)
    if(!canvas.height||canvas.height>2160)return {error:'画面尺寸不受支持'}
    const c=canvas.getContext('2d',{willReadFrequently:true})
    c.drawImage(v,0,0,canvas.width,canvas.height)
    // Look for a uniform slide background and small, high-contrast type in
    // the heading and price areas. This avoids sending ordinary footage.
    const w=canvas.width,h=Math.round(canvas.height*.8)
    const pixels=c.getImageData(0,0,w,h).data
    const bins=new Uint32Array(8)
    let edges=0,count=0
    for(let y=0;y<h;y+=3)for(let x=2;x<w;x+=3){
      const i=(y*w+x)*4
      const g=pixels[i+1]
      bins[g>>5]++
      if(y<h*.48&&Math.abs(g-pixels[i-7])>90)edges++
      count++
    }
    let peak=0
    for(let i=1;i<8;i++)peak=Math.max(peak,bins[i-1]+bins[i])
    if(peak<count*.48||edges<count*.003)return {plain:true}
    return {time:v.currentTime,jpeg:canvas.toDataURL('image/jpeg',.94).split(',')[1]}
  }catch{return {error:'播放器不允许读取画面，可改用字幕或本地转写。'}}
}
async function vision(path,code,signal,body){
  let response
  try{
    response=await fetch('http://127.0.0.1:17644/'+path,{method:'POST',credentials:'omit',
      redirect:'error',cache:'no-store',signal,headers:{'X-Shiyi-Code':code,'Content-Type':'image/jpeg'},body})
  }catch{
    signal.throwIfAborted()
    throw Error('未连接画面助手，请先启动 start-vision.cmd，保持窗口打开。')
  }
  const json=await response.json()
  check(response.ok,response.status===403?'请检查画面助手的连接码':json.error||'画面识别失败')
  return json
}
export async function scanCards(page,index,code,signal,status,preview){
  check(/^[0-9a-f]{12}$/.test(code),'请填写画面助手窗口里的 12 位连接码')
  check((await vision('pair',code,signal)).vision,'请启动画面助手')
  const {url,tabId}=page
  const meta=await inTab(tabId,sampleFrame,url,index,-1)
  check(meta?.duration>0,meta?.error||'视频尚未加载')
  const stride=Math.max(1,Math.min(4,Math.floor(meta.duration/30)),Math.ceil(meta.duration/400))
  const raw=[]
  let skipped=0,seen=0
  try{
    for(let t=Math.min(stride-1,3);t<meta.duration;t+=stride){
      signal.throwIfAborted()
      status('扫描参数卡 · '+clock(t*1000)+' / '+clock(meta.duration*1000)+' · 已找到 '+consolidate(raw).length+' 个型号')
      const frame=await inTab(tabId,sampleFrame,url,index,t)
      check(frame&&!frame.error,frame?.error||'播放器已断开')
      if(frame.skip){skipped++;continue}
      if(frame.plain)continue
      const data=Uint8Array.from(atob(frame.jpeg),c=>c.charCodeAt(0))
      const {lines}=await vision('frame',code,signal,data)
      seen++
      const rows=cardRows(lines,Math.round(frame.time*1000))
      if(rows.length){
        raw.push(...rows)
        preview?.(consolidate(raw))
      }
    }
    check(raw.length,seen?'没有找到能可靠配对的型号和价格，请尝试从字幕或语音整理。':'未找到清晰参数卡，请检查播放权限或改用文字稿。')
    return {script:tableScript(consolidate(raw),index),skipped}
  }finally{
    await inTab(tabId,(url,i,time)=>{
      const v=document.querySelectorAll('video')[i]
      if(v&&location.href===url){v.pause();v.currentTime=time}
    },url,index,meta.position).catch(()=>{})
  }
}
