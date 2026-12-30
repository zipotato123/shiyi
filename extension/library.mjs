import {studio} from './studio.mjs'
import {empty,save,remove,extract} from './model.mjs'
import {biliLink} from './bili.mjs'
import {read,observe,transaction,revert} from './storage.mjs'
import {$,catalog,show,button,action,icon,el,notify,report,navigation} from './ui.mjs'
import {editor} from './editor.mjs'
import {transfer} from './transfer.mjs'

let db=empty(), rows=catalog(db), filter='', demo=false
const modal=$('#modal'),site=$('#site'),type=$('#type'),q=$('#query')
function open(title){
  $('#modal h3').textContent=title
  const panel=$('#panel')
  panel.oninput=panel.onkeydown=null
  panel.replaceChildren()
  if(!modal.open)modal.showModal()
  return panel
}
$('#close').append(icon('close'))
$('#close').onclick=()=>modal.close()
$('.search').prepend(icon('search'))
$('#add').prepend(icon('plus'))
$('#backup').prepend(icon('backup'))
$('#demo').prepend(icon('stack'))
modal.onclose=()=>{if(!modal.open)$('#panel').replaceChildren()}
function toast(msg,steps){
  if(!steps.length)return notify(msg)
  notify(msg,button('撤销',async()=>{
    const {data}=await revert(steps)
    load(data)
    notify('已撤销')
  },'quiet'),button('关闭',()=>notify(''),'quiet'))
}
function video(tabId,row,focus,query='',guide){
  const panel=open(guide?'视频攻略':row?'视频文字稿':'视频转文字')
  const commit=async(form,old)=>{
    const {data,result,undo}=await transaction(d=>save(d,form,old))
    load(data)
    if(form.transcript){
      reset()
      if(result.duplicate&&!result.added)notify('这份文字稿已经存过')
      else toast(old?'已更新文字稿':'已保存文字稿',undo)
    }
    return result
  }
  studio(panel,{tabId,row,db,query,focus,save:commit,collect:commit,guide}).catch(report)
}
$('#quickGuide').onsubmit=e=>{
  e.preventDefault()
  const url=extract($('#guideUrl').value.trim())[0]
  if(!url)return notify('请粘贴一条完整的视频链接')
  const kind=$('#guideKind').value
  const saved=rows.entries.find(({c})=>c.transcript&&(c.url===url||biliLink(url)&&biliLink(c.url)===biliLink(url))&&
    (c.transcript.method!=='screen'||['auto','table'].includes(kind)))
  video(null,saved,null,'',{url,kind})
}
$('#guideUrl').ondrop=e=>{
  const link=e.dataTransfer.getData('text/uri-list').split('\n').find(t=>!t.startsWith('#'))
  if(link){e.preventDefault();$('#guideUrl').value=link.trim()}
}
$('#video').onclick=()=>video()
$('#video').prepend(icon('clock'))
function edit(row){
  if(row?.c.transcript)return video(null,row)
  const panel=open(row?'编辑片段':'粘贴或新建')
  editor(panel,db,{
    initial:row?{...row.c,names:row.projects}:{},manual:true,
    onSave:async form=>{
      const {data,undo,result}=await transaction(d=>save(d,form,row?.c))
      modal.close()
      filter=''
      q.value=site.value=type.value=''
      load(data)
      if(result.duplicate && !result.added) notify('已经存过')
      else toast(row?'已更新片段':result.added?'已经存过，已追加项目':'已保存到'+(form.names.join('、')||'未归类'),undo)
    }
  })
  $('#text').focus()
}
async function erase(clip){
  const {data,undo}=await transaction(d=>remove(d,clip))
  load(data)
  toast('已删除片段',undo)
}
async function eraseProject(p){
  if(!confirm('移除项目「'+p.name+'」？所有片段都会保留。'))return
  const {data,undo}=await transaction(d=>{
    d.projects=d.projects.filter(r=>r.id!==p.id)
    for(const c of d.clips) if(c.projectIds.includes(p.id)){
      c.projectIds=c.projectIds.filter(id=>id!==p.id)
      c.updated=Date.now()
    }
  })
  filter=''
  load(data)
  toast('已移除项目',undo)
}
function render(){
  const entries=rows.entries.filter(({c,site:s,type:k})=>
    (!filter || (filter==='*'?!c.projectIds.length:c.projectIds.includes(filter))) &&
    (!site.value||site.value===s) && (!type.value||type.value===k))
  const total=show(entries,q.value,{groups:rows.groups,timeline:(row,ms,term,guide)=>video(null,row,ms,term,guide),edit:demo?null:edit,remove:erase,
    blank:!db.clips.length && !q.value && !filter && !site.value && !type.value,
    reset,add:()=>edit(),demo:toggleDemo})
  $('h2').textContent=q.value?'搜索结果':filter==='*'?'未归类':db.projects.find(p=>p.id===filter)?.name||'全部片段'
  $('#total').textContent=total+' 条'
}
function sidebar(){
  const list=$('#projects')
  list.replaceChildren()
  const counts=new Map([['',db.clips.length],['*',0]])
  for(const c of db.clips) for(const id of c.projectIds.length?c.projectIds:['*']) counts.set(id,(counts.get(id)||0)+1)
  function tab(id,name,svg,p){
    const row=el('div','project')
    const b=action(name,svg,()=>{filter=id;sidebar();render()},'')
    b.lastChild.replaceWith(el('span','',name))
    b.append(el('small','',counts.get(id)||'0'))
    b.ariaPressed=String(filter===id)
    row.append(b)
    if(p && !demo) row.append(action('移除项目','delete',()=>eraseProject(p),'quiet remove',true))
    list.append(row)
  }
  tab('','全部片段','stack')
  tab('*','未归类','inbox')
  list.append(el('h4','','我的项目'))
  for(const p of [...db.projects].sort((a,b)=>b.used-a.used)) tab(p.id,p.name,'folder',p)
  if(!db.projects.length) list.append(el('p','hint','保存片段时可添加项目'))
}
function reset(){
  filter=q.value=site.value=type.value=''
  sidebar()
  render()
}
function load(data){
  db=data
  rows=catalog(db)
  const old=site.value
  const sites=[...new Set(db.sources.map(s=>s.site).filter(Boolean))].sort()
  site.replaceChildren(new Option('全部站点',''),...sites.map(s=>new Option(s,s)))
  if(sites.includes(old)) site.value=old
  if(filter!=='*'&&!db.projects.some(p=>p.id===filter))filter=''
  sidebar()
  render()
}
function example(){
  const data=empty()
  for(const [title,url,text,note,seconds,names] of [
    ['图层与输出 · 课堂笔记','https://example.org/poster','导出 PNG 时保留透明度，先关掉最底下的背景层。','交稿前检查四角有没有白边',148,['期末海报','设计素材']],
    ['图层与输出 · 课堂笔记','https://example.org/poster','点图层左边的小眼睛，隐藏背景层。','',134,['期末海报']],
    ['印前备忘','','印刷版先确认出血设置，再导出 PDF。','',null,['期末海报']],
    ['采访音轨','https://example.com/audio','先留几秒环境音，方便后期对照。','检查耳机底噪',0,['毕业短片']],
    ['参考目录','https://example.com/','', '',null,[]]
  ])save(data,{title,url,text,note,seconds,names})
  return data
}
async function toggleDemo(){
  demo=!demo
  $('#demo').lastChild.textContent=demo?'退出示例':'浏览示例'
  $('#banner').hidden=!demo
  $('#backup').hidden=$('#add').hidden=$('#video').hidden=demo
  $('#quickGuide').hidden=demo
  notify('')
  filter=q.value=site.value=type.value=''
  load(demo?example():await read())
}
$('#demo').onclick=$('#banner button').onclick=toggleDemo
$('#add').onclick=()=>edit()
$('#backup').onclick=()=>transfer(open('备份与迁移'),data=>{modal.close();load(data)}).catch(report)
q.oninput=site.onchange=type.onchange=render
navigation(reset)
async function refresh(){
  const data=await read()
  if(!demo)load(data)
}
window.addEventListener('storage',e=>{if(e.key==='recent' && !demo){rows=catalog(db);render()}})
observe(()=>refresh().catch(report))
refresh().then(()=>{
  if(location.hash==='#backup') $('#backup').click()
  if(location.hash.startsWith('#video='))video(Number(location.hash.slice(7)))
  if(location.hash.startsWith('#script=')){
    const params=new URLSearchParams(location.hash.slice(1))
    const row=rows.entries.find(r=>r.c.id===params.get('script') && r.c.transcript)
    if(row)video(null,row,params.has('ms')?Number(params.get('ms')):null,params.get('q')||'',params.has('guide')?{kind:'auto'}:null)
  }
  if(location.hash)history.replaceState(null,'',location.pathname)
  performance.mark('ready')
  document.body.dataset.ready='true'
}).catch(report)
