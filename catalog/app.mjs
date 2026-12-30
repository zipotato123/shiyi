import {ext,db,events,tree,suggest,item,split,norm,site,indexRow,merge,portable,parseData,bookmarks} from './core.mjs'
import {icons,icon} from './icons.mjs'
import {samples} from './demo.mjs'
icons()
const $=s=>document.querySelector(s), modal=$('#modal'),panel=$('#panel')
const escape=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const key='shiyi-view-4'
const small=()=>innerWidth<=850
const read=()=>{try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}}
const previous=ext?read():{}
let mode=previous.mode||'home',path=previous.path||'',demo=!ext,rows=[],live=[],examples=samples(),dirs,cache,origins,timer,shown=[],matches=[]
const labels={home:'智能知识库',all:'全部收藏',star:'星标收藏',trash:'回收站',origins:'原始收藏夹',tags:'全部标签',search:'搜索结果'}
const meta={'三维设计':[0,'cube'],'设计灵感':[1,'pen'],'开发技术':[2,'code'],'AI 工具':[3,'spark'],'摄影与后期':[4,'file']}
const q=$('#query'),scope=$('#source'),sort=$('#sort')
sort.value=previous.sort||'new'
$('#rail').hidden=small()
function toast(s){clearTimeout(timer);$('#toast').textContent=s;timer=setTimeout(()=>$('#toast').textContent='',2600)}
function fail(e){
 const msg=e.message||String(e)
 if(modal.open&&$('#error'))$('#error').textContent=msg
 else toast(msg)
}
window.onunhandledrejection=e=>fail(e.reason)
function bind(el,click){el.onclick=async e=>{try{await click(e)}catch(err){fail(err)}};return el}
function btn(html,fn,cls=''){
 const el=document.createElement('button');el.className=cls;el.innerHTML=html;return bind(el,fn)
}
function show(title,html){
 panel.innerHTML='<div class="row"><h2>'+escape(title)+'</h2><button id="close" aria-label="关闭">'+icon('close')+'</button></div>'+html+'<div class="error" role="alert" id="error"></div>'
 $('#close').onclick=()=>modal.close()
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
function remember(){
 if(!demo)try{localStorage.setItem(key,JSON.stringify({mode,path,sort:sort.value,scroll:$('#scroll').scrollTop}))}catch{}
}
function go(m,p=''){
 mode=m;path=p;q.value='';scope.value=''
 if(small())$('#rail').hidden=true
 $('#scroll').scrollTop=0;render();remember()
}
function groupBy(f){
 const m=new Map()
 for(const r of live)for(const v of f(r)){
   if(!m.has(v))m.set(v,new Set())
   m.get(v).add(r)
 }
 return m
}
let tags
function rebuild(){
 rows=demo?examples:rows
 live=rows.filter(r=>!r.trash)
 dirs=tree(live);origins=groupBy(r=>[r.origin]);tags=groupBy(r=>r.tags)
 cache=new Map(rows.map(r=>[r.url,indexRow(r)]))
 const old=scope.value
 scope.replaceChildren(new Option('全部来源',''))
 for(const name of [...new Set(rows.map(r=>site(r.url)))].sort())scope.add(new Option(name,name))
 scope.value=old;if(!scope.value)scope.selectedIndex=0
 if(path&&!({dir:dirs,origin:origins,tag:tags}[mode]?.has(path))){mode='home';path=''}
 render()
}
async function change(fn){
 if(demo){examples=fn(examples);rows=examples}
 else rows=await db(fn)
 rebuild()
}
async function modify(r,patch){
 await change(list=>{
   const old=list.find(x=>x.url===r.url)
   if(!old||old.updated!==r.updated)throw Error('此条已变动，请重新打开')
   return list.map(x=>x===old?item({...x,...patch,updated:Date.now()}):x)
 })
}
function square(name){
 const [c,i]=meta[name]||[5,'folder']
 return '<i class="square c'+c+'">'+icon(i)+'</i>'
}
function nav(){
 const box=$('#nav'),y=box.scrollTop
 box.replaceChildren()
 function tab(m,k,n,p='',name=labels[m],parent=box){
   const active=m===mode&&p===path&&!q.value
   const b=btn(icon(k)+'<span>'+escape(name)+'</span><small>'+n+'</small>',()=>go(m,p),active?'active':'')
   b.title=name;parent.append(b)
 }
 tab('home','home',live.length)
 tab('all','all',live.length)
 tab('star','star',live.filter(r=>r.star).length)
 function group(s){const el=document.createElement('div');el.className='group';el.textContent=s;box.append(el)}
 group('知识目录')
 function branches(base,parent){
   for(const [name,set] of children(base)){
     const row=document.createElement('div');row.className='branch';parent.append(row)
     tab('dir','folder',set.size,name,name.split('/').at(-1),row)
     if(children(name).length){
       const sub=document.createElement('div');sub.className='sub';parent.append(sub)
       sub.hidden=!path.startsWith(name)
       const fold=btn(icon(sub.hidden?'right':'down'),()=>{sub.hidden=!sub.hidden;fold.innerHTML=icon(sub.hidden?'right':'down')},'fold')
       fold.title='展开或折叠';row.append(fold)
       branches(name,sub)
     }
   }
 }
 branches('',box)
 group('管理')
 tab('origins','all',origins.size)
 tab('tags','tag',tags.size)
 tab('trash','trash',rows.length-live.length)
 box.scrollTop=y
}
function children(base){
 const prefix=base?base+'/':''
 return [...dirs].filter(([d])=>d.startsWith(prefix)&&!d.slice(prefix.length).includes('/'))
}
function age(t){
 const days=Math.floor((new Date().setHours(0,0,0,0)-new Date(t).setHours(0,0,0,0))/86400000)
 return days<=0?'今天':days===1?'昨天':days<7?days+' 天前':new Date(t).toLocaleDateString('zh-CN')
}
function badge(url){
 const s=site(url)
 const [bg,text]=s==='哔哩哔哩'?['#fa779b','哔']:s==='小红书'?['#f3485c','红']:s==='GitHub'?['#2a2e38',icon('code')]:s.includes('blender')?['#f38b35',icon('cube')]:s.includes('figma')?['#885ad9','F']:s==='抖音'?['#21232b','♪']:s.includes('react')?['#269cbd','R']:['#edf0f5',icon('link')]
 return '<i class="badge b'+bg.slice(1)+'">'+text+'</i>'
}
function render(){
 nav()
 const search=q.value.trim(),m=search?'search':mode
 $('#demo').hidden=!ext
 $('#demo').innerHTML=icon('spark')+(demo?'退出示例库':'体验示例库')
 $('#mode').innerHTML=icon(demo?'spark':'pc')+(demo?'示例库 · 临时体验':'仅本机')
 const crumbs=$('#crumbs');crumbs.replaceChildren()
 function crumb(text,fn){
   if(crumbs.children.length)crumbs.insertAdjacentHTML('beforeend',icon('right'))
   crumbs.append(btn(escape(text),fn))
 }
 crumb('拾遗',()=>go('home'))
 if(m==='dir')path.split('/').forEach((s,i)=>crumb(s,()=>go('dir',path.split('/').slice(0,i+1).join('/'))))
 else crumb(labels[m]||path,()=>go(mode,path))
 $('#heading').textContent=labels[m]||(m==='dir'?path.split('/').at(-1):path)
 $('#share').hidden=m!=='dir'
 const folders=$('#folders');folders.replaceChildren()
 const sets=m==='home'||m==='dir'?children(m==='dir'?path:''):m==='origins'?[...origins]:m==='tags'?[...tags]:[]
 for(const [name,set] of sets){
   const type=m==='origins'?'origin':m==='tags'?'tag':'dir'
   const title=type==='dir'?name.split('/').at(-1):name
   const b=btn(square(name)+'<span class="cut"><strong>'+escape(title)+'</strong><small>'+set.size+' 条收藏</small></span>',()=>go(type,name),'tile')
   b.title=name;folders.append(b)
 }
 const set=({dir:dirs,origin:origins,tag:tags})[m]?.get(path)
 const list=set?[...set]:m==='trash'?rows.filter(r=>r.trash):m==='star'?live.filter(r=>r.star):live
 const terms=norm(search).split(/\s+/)
 matches=list.filter(r=>(!scope.value||scope.value===site(r.url))&&terms.every(t=>cache.get(r.url).includes(t)))
 matches.sort((a,b)=>sort.value==='name'?a.title.localeCompare(b.title,'zh-CN'):sort.value==='old'?a.created-b.created:b.created-a.created)
 $('#count').textContent=matches.length
 $('#subtitle').textContent=m==='home'&&sort.value==='new'&&!scope.value?'最近收藏':m==='search'?'匹配收藏':'收藏列表'
 const box=$('#list')
 shown=[]
 if(!matches.length){
   box.innerHTML='<div class="empty">'+square('三维设计')+'<h2></h2><p></p></div>'
   const blank=!rows.length&&!search
   $('.empty h2').textContent=blank?'把散落的收藏放在一起':'这里暂时没有收藏'
   $('.empty p').textContent=blank?'导入书签，拾遗会在本地按主题整理。原文件夹会完整保留。':'试试其他关键词，或返回知识库。'
   if(blank){
     $('.empty').append(btn('导入收藏',transfer,'primary'),btn('浏览示例',toggleDemo,'outline'))
   }else $('.empty').append(btn('返回知识库',()=>go('home'),'outline'))
   return
 }
 box.innerHTML='<div class="thead"><span>名称</span><span class="tags">标签</span><span>来源</span><span class="date">收藏时间</span><span></span></div>'
 more()
}
function more(){
 $('#more')?.remove()
 const box=$('#list')
 for(const r of matches.slice(shown.length,shown.length+80)){
   const n=shown.length;shown.push(r)
   const row=document.createElement('div');row.className='entry';row.tabIndex=0
   row.innerHTML='<span class="title">'+badge(r.url)+'<span class="cut">'+escape(r.title)+'</span></span><span class="tags">'+r.tags.slice(0,3).map(t=>'<span class="pill cut">'+escape(t)+'</span>').join('')+'</span><span class="src cut">'+escape(site(r.url))+'</span><span class="date">'+age(r.created)+'</span>'
   row.title=r.title+' · '+r.origin
   const b=btn(icon(r.trash?'trash':'star'),e=>{e.stopPropagation();return r.trash?edit(r):modify(r,{star:!r.star})},'star'+(r.star?' on':''))
   b.title=r.trash?'管理':r.star?'取消星标':'加入星标'
   row.append(b)
   row.onclick=()=>edit(r)
   row.onkeydown=e=>{
     if(e.target!==row)return
     if(['Enter',' '].includes(e.key)){e.preventDefault();edit(r)}
     if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();document.querySelectorAll('.entry')[n+(e.key==='ArrowDown'?1:-1)]?.focus()}
   }
   box.append(row)
 }
 if(matches.length>shown.length){const b=btn('再显示 80 条',more);b.id='more';box.append(b)}
}
function edit(r){
 const fresh=!r
 show(fresh?'添加收藏':r.trash?'回收站':'收藏详情',
 '<label>标题<input id="title" maxlength="1024" class="field" placeholder="未填写时使用域名"></label>'+
 '<label>网址<input id="url" class="field" placeholder="https://" '+(fresh?'':'readonly')+'></label>'+
 '<label>知识目录 · 用 / 分层，逗号分隔多个目录<input class="field" maxlength="512" id="dirs" placeholder="留空自动归类" list="choices"></label><datalist id="choices"></datalist>'+
 '<label>标签<input id="labels" class="field" placeholder="用逗号分隔"></label>'+
 '<label>备注<textarea class="field" id="note" rows="2" maxlength="20000"></textarea></label>'+
 '<label>重点摘录<textarea class="field" id="quote" rows="3" maxlength="50000"></textarea></label>'+
 '<div id="extra"></div><div class="actions" id="actions"></div>')
 const fields={title:'title',url:'url',dirs:'dirs',labels:'tags',note:'note',quote:'quote'}
 for(const [id,k] of Object.entries(fields)){
   const v=r?.[k]
   $('#'+id).value=Array.isArray(v)?v.join('，'):v||''
 }
 for(const [d] of dirs)$('#choices').append(new Option(d,d))
 if(fresh&&mode==='dir')$('#dirs').value=path
 if(r){
   const extra=$('#extra')
   if(!r.dirs.length)$('#dirs').placeholder=suggest(r).join('，')||'待归类'
   extra.innerHTML='<p class="help">原始位置 · '+escape(r.origin)+'</p>'
   if(r.snapshot)extra.insertAdjacentHTML('beforeend','<details><summary>文字快照</summary><pre>'+escape(r.snapshot)+'</pre></details>')
   if(!r.trash){
     const related=live.filter(x=>x!==r&&(r.tags.some(t=>x.tags.includes(t))||[...dirs.values()].some(set=>set.has(r)&&set.has(x)&&set.size<live.length))).slice(0,3)
     if(related.length){
       extra.insertAdjacentHTML('beforeend','<h3>相关收藏</h3>')
       for(const x of related)extra.append(btn(icon('file')+'<span class="cut">'+escape(x.title)+'</span>',()=>{
         if(!panel.dataset.dirty||confirm('当前修改未保存，仍要查看相关收藏吗？'))edit(x)
       },'option'))
     }
   }
 }
 const bar=$('#actions')
 if(r)bar.append(btn(r.trash?'永久删除':'移入回收站',async()=>{
   if(r.trash){
     if(!confirm('永久删除这条收藏？'))return
     await change(list=>list.filter(x=>x.url!==r.url||!x.trash))
   }else await modify(r,{trash:true})
   modal.close()
 },'danger'))
 bar.insertAdjacentHTML('beforeend','<span class="spacer"></span>')
 if(r){
   if(!demo||!r.url.includes('demo')){
     const a=document.createElement('a');a.className='btn outline';a.rel='noopener noreferrer';a.target='_blank';a.href=r.url;a.innerHTML=icon('open')+'原文';bar.append(a)
   }
 }
 bar.append(btn(r?.trash?'恢复':'保存',async()=>{
   const data=item({...r,title:$('#title').value,url:$('#url').value.trim(),dirs:split($('#dirs').value),tags:split($('#labels').value),note:$('#note').value,quote:$('#quote').value,trash:false})
   if(fresh){
     await change(list=>{if(list.some(x=>x.url===data.url))throw Error('链接已存在，请在全部收藏或回收站查看');return [...list,data]})
     go('home')
   }else await modify(r,data)
   modal.close();toast(demo?'已更新示例，刷新后重置':'已保存至本机')
 },'primary'))
 panel.dataset.dirty=''
 panel.oninput=()=>{panel.dataset.dirty='1'}
 if(fresh)$('#url').focus()
}
async function toggleDemo(){
 demo=!demo
 rows=demo?examples:await db()
 rebuild();go('home')
}
$('#demo').onclick=toggleDemo
$('#toggle').onclick=()=>{$('#rail').hidden=!$('#rail').hidden}
$('main').addEventListener('click',e=>{if(small()&&!e.target.closest('#toggle'))$('#rail').hidden=true})
$('#new').onclick=()=>edit()
scope.onchange=sort.onchange=()=>{render();remember()}
q.oninput=()=>{$('#scroll').scrollTop=0;render()}
q.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){if(small())$('#rail').hidden=true;$('.entry')?.focus()}}
document.onkeydown=e=>{
 if(modal.open)return
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#rail').hidden=false;q.focus();q.select()}
 if(e.key==='Escape'){if(q.value){q.value='';render()}if(small())$('#rail').hidden=true}
}
window.addEventListener('pagehide',remember)
events?.addEventListener('message',async()=>{if(!demo){rows=await db();rebuild()}})

import {unpack,pack} from './transfer.mjs'
function transfer(){
 show('导入与导出','<p class="help">'+(demo?'示例模式中的变更只在本页生效。导入私人收藏请先退出示例库。':'只向本机添加收藏，不修改浏览器或原平台。')+'</p><div id="options"></div>')
 function option(k,t,d,fn){$('#options').append(btn(icon(k)+'<span>'+t+'<small>'+d+'</small></span>',fn,'option'))}
 if(!demo){
   option('all','读取浏览器书签','首次需要授权，可先选择文件夹',async()=>{
     if(!await chrome.permissions.request({permissions:['bookmarks']}))throw Error('未授权，也可使用 HTML 文件导入')
     const roots=await chrome.bookmarks.getTree()
     const options=[['全部文件夹',roots,'浏览器书签']]
     function loop(nodes,p){
       for(const n of nodes)if(n.children){
         const key=[p,n.title].filter(Boolean).join(' / ')
         if(n.title)options.push([key,n.children,'浏览器书签 / '+key])
         loop(n.children,key)
       }
     }
     loop(roots,'')
     show('选择书签目录','<select class="field" id="pick" aria-label="书签目录"></select><div class="actions"><button id="read" class="primary">预览导入</button></div>')
     options.forEach(([name],i)=>$('#pick').add(new Option(name,i)))
     bind($('#read'),()=>{const [,nodes,p]=options[$('#pick').value];preview(bookmarks(nodes,p))})
   })
   option('file','导入文件','拾遗 .shiyi、浏览器 HTML、旧版拾遗链接 JSON',()=>{
     const f=document.createElement('input');f.type='file';f.accept='.shiyi,.json,.html,.htm'
     f.onchange=async()=>{try{if(f.files[0])preview(await unpack(f.files[0]))}catch(e){fail(e)}}
     f.click()
   })
 }
 option('upload','备份个人收藏库','含目录、备注、文字快照和回收站 · 未加密',async()=>{
   if(!rows.length)throw Error('收藏库为空')
   await pack(rows,false,'');modal.close()
 })
 option('share','分享指定目录','只导出标题、原网址、目录和标签',()=>{
   if(!dirs.size)throw Error('暂无可分享目录')
   shareDialog(mode==='dir'?path:dirs.keys().next().value)
 })
}
function preview(data){
 if(!data.length)throw Error('没有可导入的网页链接')
 const plan=merge(rows,data)
 show('确认导入','<p class="help">共 '+data.length+' 条 · 新增 '+plan.added+' 条 · 同网址 '+plan.skipped+' 条。仅按网址合并，旧版文字稿迁移为文字快照，时间轴不迁移。</p>'+
 '<select class="field" aria-label="重复处理" id="conflict"><option value="keep">保留本地，跳过重复链接</option><option value="replace">同网址用导入记录覆盖，含备注和回收站状态</option></select><div id="peek"></div><div class="actions"><button class="outline" id="cancel">取消</button><button class="primary" id="confirm">确认导入</button></div>')
 $('#peek').innerHTML=data.slice(0,5).map(x=>'<div class="help cut">'+escape(x.title)+'</div>').join('')
 $('#cancel').onclick=()=>modal.close()
 bind($('#confirm'),async()=>{
   const overwrite=$('#conflict').value==='replace'
   if(overwrite&&!confirm('同网址的整条本地记录将替换为文件里的内容，可能丢失原备注。继续吗？'))return
   let result
   await change(list=>{result=merge(list,data,overwrite);return result.rows})
   modal.close();go('home');toast('新增 '+result.added+' 条，更新 '+result.changed+' 条，跳过 '+result.skipped+' 条')
 })
}
function shareDialog(folder){
 show('分享目录','<p class="help">包含子目录中的收藏。仅分享所选目录路径、标题、标签和原链接。请检查网址参数及标题中是否含有私人信息。</p><select aria-label="选择目录" class="field" id="folder"></select><div id="sharelist"></div><div class="actions"><button class="primary" id="export">导出目录</button></div>')
 const f=$('#folder')
 for(const [name,set] of dirs)f.add(new Option(name+' · '+set.size+' 条',name))
 f.value=folder
 const update=()=>{$('#sharelist').innerHTML=[...dirs.get(f.value)].map(r=>'<p class="help">'+escape(r.title)+'<br>'+escape(r.url)+'<br>'+escape(r.tags.join(' · '))+'</p>').join('')}
 f.onchange=update;update()
 bind($('#export'),async()=>{await pack([...dirs.get(f.value)],true,f.value);modal.close()})
}
$('#share').onclick=()=>shareDialog(path)
$('#transfer').onclick=transfer
$('#settings').onclick=()=>{
 show('设置','<p class="help">拾遗 · 知识目录 0.4.0</p><h3>数据与隐私</h3><p class="help">收藏、分类与搜索在本机运行。无账号、无后台上传。仅主动收藏时读取当前页的可见文本。迁移或卸载前请导出备份。</p><h3>目录规则</h3><p class="help">用标题、网址、标签和摘录匹配主题。手动指定目录优先。主题达到 20 条且子主题至少有 5 条时自动细分。</p><h3>键盘操作</h3><p class="help">Ctrl K 搜索 · ↑ ↓ 浏览 · 空格查看 · Esc 关闭</p><button class="outline" id="backup">导入与导出</button>')
 $('#backup').onclick=transfer
}
async function start(){
 if(ext)rows=await db()
 rebuild()
 if(ext&&location.hash==='#import'){history.replaceState(null,'',location.pathname);transfer()}
 while(shown.length< matches.length&&$('#scroll').scrollHeight<previous.scroll+$('#scroll').clientHeight)more()
 $('#scroll').scrollTop=previous.scroll||0
 document.body.dataset.ready='1'
}
start().catch(fail)
