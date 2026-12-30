import {inspect,readTrack,bindPage,seek,transcribe,recordTab} from './media.mjs'
import {clock,time as parseClock,methods,parseCaptions,exportScript,matching,fold,validateScript} from './transcript.mjs'
import {check,parseTime,citation} from './model.mjs'
import {button,el,marked} from './ui.mjs'
import {biliLink,connectBili,recordBili} from './bili.mjs'
import {guideView} from './guide-view.mjs'
import {reviewTitle,buildGuide} from './guide.mjs'
import {scanCards} from './frames.mjs'

const mediaById=new Map()
let visionCode='',speechCode=''
export async function studio(panel,{tabId,row,db,query='',save,collect,focus,guide}){
  const modal=panel.closest('dialog')
  modal.classList.add('studio')
  const controller=new AbortController()
  const {signal}=controller
  const initial=row?.c
  let script=initial && structuredClone(initial.transcript)
  let page,stop,media=mediaById.get(initial?.id),objectUrl,recording,busy=false,dirty=false
  const get=s=>panel.querySelector(s)
  panel.innerHTML=`
    <div class="videoMeta">
      <label>标题<input id="film" placeholder="视频标题" maxlength="1024"></label>
      <div><label for="address">原链接</label><div class="tools"><input id="address" placeholder="粘贴 B 站视频链接，或留空"><button id="connect" type="button">连接 B 站</button></div></div>
    </div>
    <div id="ingest">
      <div id="trackBox">
        <p id="trackInfo"></p><div id="trackTools" class="tools"></div>
      </div>
      <div id="visionBox" hidden>
        <strong>从画面提取测评表</strong>
        <p>启动画面助手 start-vision.cmd。拾遗将跳转取样，把型号、价格和参数在本机配对。扫描时请勿操作原视频。</p>
        <div class="tools"><input id="visionCode" type="password" maxlength="12" autocomplete="off" aria-label="画面助手连接码" placeholder="画面助手的 12 位连接码">
        <button id="scan" class="primary">扫描参数卡</button></div>
        <small id="latestRows"></small>
      </div>
      <div class="switches"><button id="useFile" aria-pressed="true">导入已有字幕</button><button id="useAI" aria-pressed="false">本地 AI 转写</button></div>
      <div id="files">
        <label class="fileBox">选择字幕文件 <small>SRT · WebVTT · BCC，UTF-8 编码</small>
        <input id="subtitles" type="file" accept=".vtt,.srt,.bcc,.json"></label>
      </div>
      <div id="assistant" hidden>
        <p>解压独立 AI 包，双击 start.cmd。输入窗口中的连接码，音频只交给本机助手。</p>
        <div class="tools">
          <input id="code" type="password" placeholder="12 位连接码" autocomplete="off" maxlength="12" aria-label="连接码">
          <select id="language" aria-label="识别语言"><option value="zh">中文</option><option value="auto">自动检测</option><option value="en">英语</option><option value="ja">日语</option></select>
          <button id="record">录制标签页音频</button>
        </div>
        <div class="tools" id="online" hidden><button id="fromBili" class="primary">从头播放并转写</button><small>只读取此视频音轨。若未自动播放，请在 B 站点播放并保持原速。</small></div>
        <label id="baseLabel" hidden>录制开始时的视频位置<input id="offset" value="00:00" placeholder="分:秒"></label>
        <p id="recordInfo">录制时请选择标签页并分享音频。请从开头以正常速度连续播放，或手填起始位置。</p>
      </div>
    </div>
    <div class="tools mediaTools"><label class="attach">关联本地音视频<input id="media" type="file" accept="audio/*,video/*,.mkv,.webm,.m4a"></label>
      <span id="filename">仅本次使用，不存入资料库</span>
      <button id="run" class="primary" hidden>开始转写</button>
    </div>
    <video id="player" controls hidden preload="metadata"></video>
    <div id="progress" role="status"></div>
    <button id="partial" hidden>只转写已播放部分</button>
    <button id="interrupt" class="quiet" hidden>取消转写</button>
    <div id="timeline" hidden>
      <div class="switches" id="guideBar" hidden><button id="showGuide">攻略</button><button id="showText">文字稿</button>
        <div id="guideActions" class="tools">
          <select id="guideMode" aria-label="整理方式"><option value="auto">自动选择</option><option value="steps">操作步骤</option><option value="chapters">章节要点</option><option value="table">测评表格</option></select>
          <button id="copyGuide">复制攻略</button><button id="md">Markdown</button><button id="csv">导出 CSV</button>
        </div>
      </div>
      <div id="guideBody" hidden></div>
      <div class="tools scriptTop"><strong id="summary"></strong><input type="search" id="within" placeholder="在文字稿中搜索" maxlength="160" aria-label="在文字稿中搜索">
      <button id="txt">TXT</button><button id="srt">SRT</button></div>
      <div id="lines"></div>
      <div id="details"><label>备注<input id="memo" placeholder="这段视频讲了什么？"></label>
      <div class="tools"><input id="group" list="names" placeholder="项目名，按添加可多选" maxlength="80" aria-label="项目名"><datalist id="names"></datalist><button id="addGroup">添加</button><div id="tags"></div></div></div>
      <div class="tools saveBar"><small id="tips">点时间定位 · 可逐句校对或调时</small><button id="saveScript" class="primary">保存文字稿</button></div>
    </div>`
  const player=get('#player'), info=get('#progress'), film=get('#film'),url=get('#address')
  const within=get('#within'),lineBox=get('#lines'),group=get('#group'),tags=new Set(row?.projects)
  get('#visionCode').value=visionCode
  get('#code').value=speechCode
  const status=(text,bad=false)=>{
    info.textContent=text
    info.className=bad?'error':''
    if(bad)info.scrollIntoView({block:'nearest'})
  }
  const leave=()=>!(dirty||busy||stop||recording) || confirm('文字稿或修改还没有保存，确定关闭？')
  modal.oncancel=e=>{if(!leave())e.preventDefault()}
  const close=document.querySelector('#close')
  close.onclick=()=>{if(leave())modal.close()}
  modal.addEventListener('close',()=>{
    controller.abort()
    player.pause()
    if(objectUrl)URL.revokeObjectURL(objectUrl)
    modal.classList.remove('studio')
    modal.oncancel=null
    close.onclick=()=>modal.close()
  },{once:true})
  async function run(fn){
    if(busy)return
    busy=true
    const inputs=[...panel.querySelectorAll('button,select,input,textarea')].filter(el=>!el.disabled)
    for(const b of inputs)b.disabled=true
    try{await fn()}catch(e){if(!signal.aborted)status(e.name==='NotAllowedError'?'未授权共享标签页音频':e.message,true)}
    finally{
      busy=false
      for(const b of inputs)b.disabled=false
    }
  }
  function attach(file){
    if(objectUrl)URL.revokeObjectURL(objectUrl)
    objectUrl=URL.createObjectURL(file)
    player.src=objectUrl
    player.hidden=false
    get('#filename').textContent=file.name
    if(initial)mediaById.set(initial.id,file)
    if(!film.value)film.value=file.name.replace(/\.[^.]+$/,'')
  }
  if(media)attach(media)
  get('#media').onchange=e=>{
    if(!e.target.files.length)return
    media=e.target.files[0]
    recording=null
    get('#baseLabel').hidden=true
    attach(media)
    if(!script)mode(!get('#assistant').hidden)
  }
  const copy=async text=>{
    try{await navigator.clipboard.writeText(text);status('已复制')}
    catch{status('无法自动复制，请选中文字后用 Ctrl+C',true)}
  }
  function drawTags(){
    const container=get('#tags')
    container.replaceChildren()
    for(const name of tags)container.append(button(name+' ×',()=>{tags.delete(name);dirty=true;drawTags()},'chip'))
  }
  function addGroup(){
    if(group.value.trim())tags.add(group.value.trim())
    group.value=''
    drawTags()
  }
  for(const p of db.projects)get('#names').append(new Option(p.name,p.name))
  get('#addGroup').onclick=addGroup
  group.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)addGroup()}
  for(const field of [film,url,group,get('#memo')])field.oninput=()=>{dirty=!!script}
  function form(){
    addGroup()
    return {url:url.value.trim(),title:film.value.trim()||'视频文字稿',text:'',note:get('#memo').value,
      seconds:null,names:[...tags],transcript:validateScript(script)}
  }
  async function move(cue){
    try{
      if(player.src && player.readyState<1)await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('播放器尚未就绪，请检查本地媒体格式')),6000)
        player.addEventListener('loadedmetadata',()=>{clearTimeout(timer);resolve()},{once:true})
      })
      if(signal.aborted)return
      await seek(url.value.trim(),script.video,cue.start,player)
      status('已请求定位到 '+clock(cue.start))
    }catch(e){if(!signal.aborted)status(e.message,true)}
  }
  function draw(){
    const terms=fold(within.value).trim().split(/\s+/).filter(Boolean)
    const cues=matching(script.cues,terms)
    const total=cues.length
    get('#summary').textContent=methods[script.method]+' · '+(terms.length?total+' / ':'')+script.cues.length+' 句'
    lineBox.replaceChildren()
    let pos=0
    if(!total)lineBox.append(el('p','muted','没有匹配的字幕。试试缩短关键词，或清空搜索查看全文。'))
    function more(){
      const until=Math.min(pos+80,total)
      for(;pos<until;pos++){
        const cue=cues[pos]
        const line=el('div','cue')
        line.dataset.ms=cue.start
        const time=button(clock(cue.start),()=>move(cue),'stamp')
        time.title=clock(cue.start,true)+' — '+clock(cue.end,true)
        const body=marked(cue.text,terms,'speech')
        const timing=button('调时',()=>{
          const entry=prompt('开始和结束时间（用空格分隔，可精确到毫秒）',clock(cue.start,true)+' '+clock(cue.end,true))
          if(entry===null)return
          try{
            const parts=entry.trim().split(/\s+/)
            check(parts.length===2,'请输入两个时间，例如 00:05,100 00:07,200')
            const [start,end]=parts.map(parseClock)
            const i=script.cues.indexOf(cue)
            check(end>start && end<=360000000 && start>=(script.cues[i-1]?.start??0) && start<=(script.cues[i+1]?.start??Infinity),'结束时间应晚于开始，且不能打乱字幕顺序')
            Object.assign(cue,{start,end})
            line.dataset.ms=start
            time.textContent=clock(start)
            time.title=clock(start,true)+' — '+clock(end,true)
            dirty=true
            status('本句已调时，请保存修改')
          }catch(e){status(e.message,true)}
        },'quiet')
        const edit=button('校对',()=>{
          const field=el('textarea')
          field.value=cue.text
          field.maxLength=10000
          const commit=()=>{
            if(!field.value.trim())status('请保留字幕文字，已恢复上一版内容',true)
            else
            cue.text=field.value.trim()
            dirty=true
            field.replaceWith(marked(cue.text,terms,'speech'))
          }
          field.oninput=()=>{if(field.value.trim()){cue.text=field.value.trim();dirty=true}}
          field.onblur=commit
          field.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();field.blur()}}
          line.querySelector('.speech')?.replaceWith(field)
          field.focus()
        },'quiet')
        const actions=el('div','cueActions')
        actions.append(edit,timing,button('复制',()=>copy(citation({projects:[...tags],c:{title:film.value,url:url.value,text:cue.text,seconds:Math.floor(cue.start/1000)}})),'quiet'),
          button('摘录',async()=>{
            try{
              const data=form()
              delete data.transcript
              const result=await collect({...data,seconds:Math.floor(cue.start/1000),text:cue.text,note:''})
              status(result.duplicate?'这句已经存过':'已单独收藏这句字幕')
            }catch(e){status(e.message,true)}
          },'quiet'))
        line.append(time,body,actions)
        lineBox.append(line)
      }
      if(pos<total)lineBox.append(button('再显示 80 句',e=>{e.currentTarget.remove();more()},'more'))
    }
    more()
    lineBox.scrollTop=0
  }
  const view=guideView(panel,{move,film,url,copy,status,changed:()=>{dirty=true;draw()}})
  function present(value){
    script=value
    dirty=!initial
    modal.scrollTop=0
    get('#timeline').hidden=false
    get('#ingest').hidden=true
    get('#connect').hidden=true
    get('#run').hidden=true
    const screen=script.method==='screen'
    get('#saveScript').textContent=initial?'保存修改':screen?'保存对比表':guide?'保存攻略与文字稿':'保存文字稿'
    status(screen?'来自画面采样，可能漏项或误读。列号按原画面从左向右排列。':script.method==='ai'?'AI 可能听错，请核对专有名词和分句位置。':'')
    drawTags()
    draw()
    view(value,guide?.kind||(!initial&&screen?'table':null))
  }
  within.oninput=draw
  get('#saveScript').onclick=()=>run(async()=>{
    const result=await save(form(),initial)
    if(media)mediaById.set(result.clip.id,media)
    dirty=false
    modal.close()
  })
  for(const fmt of ['txt','srt'])get('#'+fmt).onclick=()=>{
    const a=el('a')
    a.download=(film.value||'拾遗文字稿').slice(0,90).replace(/[\\/:*?"<>|]/g,'_')+'.'+fmt
    a.href=URL.createObjectURL(new Blob([exportScript(script,fmt)],{type:'text/plain;charset=utf-8'}))
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  if(initial){
    film.value=initial.title
    url.value=initial.url
    get('#memo').value=initial.note
    within.value=query
    present(script)
    if(!lineBox.querySelector('.cue')){within.value='';draw()}
    if(focus!=null){
      const cue=script.cues.find(c=>c.start===focus)
      if(cue)await move(cue)
    }
    return
  }
  function mode(ai){
    get('#useAI').ariaPressed=String(ai)
    get('#useFile').ariaPressed=String(!ai)
    get('#files').hidden=ai
    get('#assistant').hidden=!ai
    get('#run').hidden=!ai||(!get('#online').hidden&&!media&&!recording)
    get('#recordInfo').hidden=!get('#online').hidden
  }
  get('#useAI').onclick=()=>mode(true)
  get('#useFile').onclick=()=>mode(false)
  get('#subtitles').onchange=e=>{
    const file=e.target.files[0]
    if(!file)return
    run(async()=>{
      check(file.size<=8*1024*1024,'字幕文件不能超过 8 MiB')
      const data=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
      const parsed=parseCaptions(data,'file',videoIndex())
      if(!film.value)film.value=file.name.replace(/\.[^.]+$/,'')
      present(parsed)
    })
    e.target.value=''
  }
  const record=get('#record')
  record.onclick=async()=>{
    if(stop){stop();return}
    try{
      record.disabled=true
      stop=await recordTab(blob=>{
        recording=blob
        stop=null
        for(const el of tools.querySelectorAll('button,select'))el.disabled=false
        record.textContent='重新录制'
        get('#filename').textContent='已录制 '+(blob.size/1048576).toFixed(2)+' MiB 音频'
        get('#run').disabled=false
        get('#run').hidden=false
        get('#media').disabled=get('#useFile').disabled=false
        get('#scan').disabled=get('#connect').disabled=get('#fromBili').disabled=false
        status('录音完成，请核对起始位置，再开始转写。')
      },signal)
      for(const el of tools.querySelectorAll('button,select'))el.disabled=true
      player.pause()
      player.removeAttribute('src')
      player.load()
      media=null
      player.hidden=true
      get('#baseLabel').hidden=false
      get('#recordInfo').hidden=false
      get('#run').disabled=get('#media').disabled=get('#useFile').disabled=true
      get('#scan').disabled=get('#connect').disabled=get('#fromBili').disabled=true
      record.textContent='停止录制'
      status('录制中 · 回到视频标签播放，完成后点停止录制。')
    }catch(e){status(e.name==='NotAllowedError'?'已取消共享或未授权录制':e.message,true)}
    finally{record.disabled=false}
  }
  function recognize(online){
    return run(async()=>{
      if(online)check(page&&biliLink(url.value.trim())===biliLink(page.url),'链接已更改，请重新连接 B 站')
      const offset=!online&&recording?(parseTime(get('#offset').value.trim())||0)*1000:0
      const cancel=get('#interrupt'),job=new AbortController()
      const abort=()=>job.abort(Error('已取消转写'))
      signal.addEventListener('abort',abort,{once:true})
      cancel.onclick=abort
      cancel.hidden=cancel.disabled=false
      try{
        const partial=get('#partial')
        let excerpt=false
        const source=online?()=>recordBili(page,videoIndex(),job.signal,status,finish=>{
          partial.hidden=partial.disabled=false
          partial.onclick=()=>{partial.hidden=true;excerpt=true;finish()}
        }).finally(()=>{partial.hidden=true;partial.onclick=null}):recording||media
        const result=await transcribe(source,get('#code').value.trim(),get('#language').value,job.signal,status,videoIndex(),offset)
        speechCode=get('#code').value.trim()
        job.signal.throwIfAborted()
        if(online){
          media=null
          player.pause()
          player.removeAttribute('src')
          player.load()
          player.hidden=true
          get('#filename').textContent='播放来源 · B 站'
        }
        present(result)
        if(excerpt)status('仅转写了已播放部分，请校对后保存。')
        recording=null
        dirty=true
      }finally{
        cancel.hidden=true
        signal.removeEventListener('abort',abort)
      }
    })
  }
  get('#run').onclick=()=>recognize(false)
  get('#fromBili').onclick=()=>recognize(true)
  get('#code').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)recognize(!get('#online').hidden&&!media&&!recording)}
  const scan=()=>run(async()=>{
    check(page&&biliLink(url.value.trim())===biliLink(page.url),'链接已更改，请重新连接 B 站')
    const cancel=get('#interrupt'),job=new AbortController()
    const abort=()=>job.abort(Error('已取消画面扫描'))
    signal.addEventListener('abort',abort,{once:true})
    cancel.onclick=abort
    cancel.textContent='取消扫描'
    cancel.hidden=cancel.disabled=false
    get('#latestRows').textContent=''
    status('正在连接本机画面助手…')
    try{
      const code=get('#visionCode').value.trim()
      const result=await scanCards(page,videoIndex(),code,job.signal,status,rows=>{
        get('#latestRows').textContent='最近识别 · '+rows.slice(-3).map(r=>r.型号).join('、')
      })
      job.signal.throwIfAborted()
      visionCode=code
      media=recording=null
      player.pause()
      player.removeAttribute('src')
      player.load()
      player.hidden=true
      get('#filename').textContent='播放来源 · B 站'
      present(result.script)
      if(result.skipped)status('已跳过 '+result.skipped+' 个未能加载的画面。表格只含识别到的项目，请核对。')
    }finally{
      cancel.textContent='取消转写'
      cancel.hidden=true
      signal.removeEventListener('abort',abort)
    }
  })
  get('#scan').onclick=scan
  get('#visionCode').onkeydown=e=>{if(e.key==='Enter')scan()}

  function videoIndex(){return Number(get('#videoIndex')?.value||0)}
  const trackInfo=get('#trackInfo'),tools=get('#trackTools')
  function listTracks(){
    const video=page.videos[videoIndex()]
    const bili=!!biliLink(page.url)
    get('#visionBox').hidden=!bili
    get('#online').hidden=!bili
    get('#fromBili').textContent=video.duration?'从头播放并转写 · '+clock(video.duration*1000):'从头播放并转写'
    get('#offset').value=clock(video.position*1000)
    tools.querySelectorAll('.track').forEach(n=>n.remove())
    if(!video.tracks.length){
      trackInfo.textContent=bili?'已连接 B 站 · 未发现可读的标准字幕，可用本地 AI 转写或导入字幕。':'没有可读的字幕轨。可导入已有字幕，或使用本地 AI 转写。'
      if(bili)mode(true)
      return
    }
    mode(false)
    trackInfo.textContent='找到 '+video.tracks.length+' 条字幕轨，选择语言后读取，无需转写。'
    const tracks=el('select','track')
    tracks.ariaLabel='字幕语言'
    for(const t of video.tracks)tracks.append(new Option(t.label||t.language||'字幕 '+(t.index+1),t.index))
    const best=video.tracks.find(t=>t.active)||video.tracks.find(t=>/^zh/i.test(t.language))
    if(best)tracks.value=best.index
    tools.append(tracks,button('读取字幕',()=>run(async()=>{
      status('正在读取原网页提供的字幕…')
      present(await readTrack(page,videoIndex(),Number(tracks.value)))
    }),'primary track'))
  }
  function showPage(value){
    page=value
    tools.replaceChildren()
    film.value=page.title
    url.value=biliLink(page.url)||page.url
    bindPage(url.value,page.tabId)
    if(!page.videos.length){trackInfo.textContent='主页面没有可读的视频，可以手动导入字幕或选择音视频。';return}
    const videos=el('select')
    videos.id='videoIndex'
    videos.hidden=page.videos.length===1
    videos.ariaLabel='选择视频'
    page.videos.forEach((v,i)=>videos.append(new Option('视频 '+(i+1)+' · '+clock(v.position*1000),i)))
    videos.onchange=listTracks
    tools.append(videos)
    listTracks()
  }
  get('#connect').onclick=()=>run(async()=>{
    status('正在打开 B 站并检查字幕，请留意浏览器的授权提示…')
    const connected=await connectBili(url.value.trim(),signal)
    if(signal.aborted)return
    showPage(connected)
    status('')
  })
  if(guide){
    url.value=guide.url
    let next
    await run(async()=>{
      status('打开原视频，正在检查可读字幕和测评信息…')
      const connected=await connectBili(url.value,signal)
      if(signal.aborted)return
      showPage(connected)
      const table=guide.kind==='table'||guide.kind==='auto'&&reviewTitle(page.title)
      const track=get('select.track')
      if(track){
        try{
          const result=await readTrack(page,videoIndex(),Number(track.value))
          if(signal.aborted)return
          if(!table||buildGuide(result,page.title,'table').rows.length>=2){present(result);return}
        }catch{if(signal.aborted)return}
      }
      if(table){
        status('测评视频 · 输入画面助手连接码，按回车自动整理对比表。也可以手动读取字幕。')
        next=visionCode?scan:()=>get('#visionCode').focus()
      }else{
        mode(true)
        status('未取得可用字幕。输入语音助手连接码，按回车从头播放并整理攻略。')
        next=speechCode?()=>recognize(true):()=>get('#code').focus()
      }
    })
    if(!signal.aborted)await next?.()
    return
  }
  trackInfo.textContent='粘贴 B 站完整视频链接后点「连接 B 站」，或从视频网页的拾遗图标进入。'
  if(tabId){
    try{
      const current=await inspect(tabId)
      if(signal.aborted||script||!current||busy||stop)return
      showPage(current)
    }catch{trackInfo.textContent='无法访问原播放器，可以手动导入字幕或选择音视频。'}
  }
}
