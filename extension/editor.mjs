import {parseTime, stamp, extract, limits} from './model.mjs'
import {el,button,report} from './ui.mjs'

export function editor(box,db,{initial={},draft,manual=false,onSave}){
  const popup=!!draft
  box.innerHTML=`
    <div class="draft"></div>
    <label class="excerpt"><span>摘录</span><textarea id="text" placeholder="粘贴分享文案、链接或一段文字"></textarea></label>
    <div class="links"></div>
    <div class="videos"></div>
    <label><span>标题</span><input id="title" placeholder="给片段起个名字（选填）"></label>
    <label class="url"><span>原链接</span><input id="url" placeholder="https://…（可留空）"></label>
    <label><span>备注</span><textarea id="note" placeholder="下次用在哪一步？"></textarea></label>
    <div class="row timeRow"><label><span>时间点</span><input id="seconds" placeholder="分:秒 或 时:分:秒"></label>
    <button class="clearTime" type="button">清空时间</button></div>
    <div class="projectLabel">项目 <small>可多选</small></div><div class="chips"></div>
    <div class="row newProject"><input id="project" aria-label="添加项目" placeholder="输入新项目名"><button type="button">添加</button></div>
    <div role="alert"></div><div class="submit"><button type="button" id="save" class="primary"></button></div>`
  const get=s=>box.querySelector(s)
  const fields=['text','title','url','note','seconds','project']
  const input=k=>get('#'+k)
  const selected=new Set()
  const projects=db.projects.slice().sort((a,b)=>b.used-a.used).map(p=>p.name)
  const videos=initial.videos||[]
  for(const k of fields){
    input(k).autocomplete='off'
    input(k).spellcheck=false
  }
  const save=get('#save'), error=get('[role=alert]')
  let expanded=false,autoUrl='',busy=false
  function label(){
    save.textContent=!popup?(initial.id?'保存修改':'保存片段'):input('seconds').value?'保存时间点 ↵':input('text').value?'保存摘录 ↵':input('url').value?'保存当前页 ↵':'保存片段 ↵'
  }
  function chips(){
    const holder=get('.chips')
    holder.replaceChildren()
    const names=[...new Set([...selected,...(expanded?projects:projects.slice(0,3))])]
    for(const name of names){
      const b=button(name,()=>{
        if(selected.has(name)) selected.delete(name)
        else selected.add(name)
        chips()
        persist()
      },'chip')
      b.ariaPressed=String(selected.has(name))
      holder.append(b)
    }
    if(projects.length>3) holder.append(button(expanded?'收起':'全部项目',()=>{expanded=!expanded;chips()},'quiet'))
  }
  function detect(){
    if(!manual || initial.id) return
    const links=extract(input('text').value)
    const list=get('.links')
    list.replaceChildren()
    if(input('url').value===autoUrl){
      autoUrl=links.length===1?links[0]:''
      input('url').value=autoUrl
    }
    if(links.length>1){
      list.append('选择一个原链接，或留空保存全文')
      for(const link of links) list.append(button(link,()=>{
        input('url').value=autoUrl=link
        label()
        persist()
      },'choice'))
    }
  }
  function values(){return Object.fromEntries(fields.map(k=>[k,input(k).value]))}
  function persist(){
    if(!draft || busy) return
    try{
      localStorage.setItem(draft,JSON.stringify({...values(),names:[...selected]}))
      draftTools()
    }catch{error.textContent='草稿空间不足，请保存后再关闭'}
  }
  function draftTools(){
    if(!draft) return
    const area=get('.draft')
    area.replaceChildren()
    if(localStorage.getItem(draft)) area.append('本页草稿已保留',button('清除草稿',()=>{
      localStorage.removeItem(draft)
      fill(initial)
      draftTools()
    },'quiet'))
  }
  function fill(data){
    selected.clear()
    for(const name of data.names||[]) selected.add(name)
    for(const k of fields) input(k).value=k==='seconds' && typeof data[k]==='number'?stamp(data[k]):data[k]??''
    label()
    chips()
  }
  fill(draft && localStorage.getItem(draft)?JSON.parse(localStorage.getItem(draft)):initial)
  draftTools()
  if(popup && !manual && !input('text').value) get('.excerpt').classList.add('short')
  if(videos.length>1) get('.videos').append('请选择要记的视频')
  for(const v of videos){
    const name=videos.length>1?v.label+' · ':''
    if(v.seconds===null) get('.videos').append(el('small','',name+'时间不可读，请手填'))
    else get('.videos').append(button(name+'记住 '+stamp(v.seconds),()=>{
      input('seconds').value=stamp(v.seconds)
      label(); persist()
    },'remember'))
  }
  get('.clearTime').onclick=()=>{input('seconds').value='';label();persist()}
  input('project').maxLength=limits.project
  function add(){
    const name=input('project').value.trim()
    if(name) selected.add(name)
    input('project').value=''
    chips()
    persist()
  }
  get('.newProject button').onclick=add
  box.oninput=e=>{
    if(e.target===input('text')) detect()
    label()
    persist()
  }
  save.onclick=async()=>{
    if(busy)return
    error.textContent=''
    try{
      const {title,url,text,note,seconds,project}=values()
      if(project.trim()) add()
      const form={title:title.trim()||url.trim().slice(0,160)||'随手记',url:url.trim(),
        text:text.trim()?text:'',note:note.trim()?note:'',seconds:parseTime(seconds.trim()),names:[...selected]}
      busy=save.disabled=true
      await onSave(form)
      if(draft){localStorage.removeItem(draft);draftTools()}
    }catch(e){
      error.textContent=e.message
      if(!box.isConnected) report(e)
    }finally{busy=save.disabled=false}
  }
  box.onkeydown=e=>{
    if(e.key!=='Enter'||e.isComposing||e.shiftKey||e.target.tagName==='BUTTON') return
    if(e.target===input('project') && input('project').value.trim()){e.preventDefault();add();return}
    if(!popup && e.target.tagName==='TEXTAREA' && !e.ctrlKey) return
    e.preventDefault()
    save.click()
  }
  return save
}
