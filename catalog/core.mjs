export const ext=!!globalThis.chrome?.runtime?.id
export const norm=s=>String(s||'').normalize('NFKC').toLowerCase().trim()
export const split=s=>[...new Set(String(s||'').split(/[，,、\n]/).map(t=>t.trim()).filter(Boolean))]
const topics=[
 ['三维设计',/blender|建模|三维|3d\b|sketchup|渲染|geometry nodes|houdini|材质|c4d|maya/i,
 [['Blender',/blender|geometry nodes/i],['SketchUp',/sketchup/i],['材质与纹理',/贴图|材质|纹理|texture/i],['灯光与渲染',/灯光|渲染|cycles|hdri/i]]],
 ['设计灵感',/figma|界面|设计|灵感|排版|配色|字体|图标|illustrat|dribbble|behance|字体|typography/i,
 [['界面设计',/figma|界面|组件|ui\b/i],['字体与排版',/font|字体|排版/i]]],
 ['开发技术',/编程|代码|前端|开发|github|javascript|typescript|python|css\b|rust\b|react\b|html\b|api\b/i,
 [['前端',/前端|javascript|css|react|html/i],['Python',/python/i]]],
 ['AI 工具',/\bai\b|大模型|机器学习|chatgpt|openai|人工智能|深度学习|llm|提示词|ollama|comfyui|huggingface|midjourney/i,
 [['图像生成',/图像|comfyui|midjourney/i],['语言模型',/大模型|llm|ollama|chatgpt/i]]],
 ['摄影与后期',/摄影|后期|剪辑|拍摄|视频制作|达芬奇|pr教程|调色|lightroom/i,[]],
 ['建筑设计',/建筑|立面|室内设计|景观|archdaily|revit/i,[]],
 ['生活与旅行',/美食|健身|旅行|菜谱|攻略|徒步|烘焙|穿搭/i,[]]
]
export function suggest(r){
 const t=[r.title,r.tags.join(' '),r.origin,r.quote.slice(0,300),r.url].join(' ')
 return topics.filter(([,re])=>re.test(t)).map(([name])=>name)
}
export function tree(rows){
 const map=new Map()
 function add(path,r){
   if(!map.has(path))map.set(path,new Set())
   map.get(path).add(r)
 }
 for(const r of rows){
   if(r.trash)continue
   const dirs=r.dirs.length?r.dirs:suggest(r)
   if(!dirs.length)add('待归类',r)
   for(const path of dirs){
     const names=path.split('/')
     names.forEach((_,i)=>add(names.slice(0,i+1).join('/'),r))
   }
 }
 for(const [name,,subs] of topics){
   const group=map.get(name)
   if(!group||group.size<20)continue
   for(const [sub,re] of subs){
     const hits=[...group].filter(r=>!r.dirs.length&&re.test(r.title+' '+r.tags.join(' ')))
     if(hits.length>=5)hits.forEach(r=>add(name+'/'+sub,r))
   }
 }
 return new Map([...map].sort(([a,x],[b,y])=>a==='待归类'?1:b==='待归类'?-1:y.size-x.size))
}
export function urlKey(raw){
 let u
 try {u=new URL(raw)}catch{throw Error('请输入完整的网址')}
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.href.length>8192)throw Error('仅支持不含登录凭据的 HTTP / HTTPS 链接')
 if(u.hostname==='www.bilibili.com'&&/^\/video\/(BV\w{10}|av\d+)\/?$/.test(u.pathname)){
   const p=u.searchParams.get('p')
   return u.origin+u.pathname.replace(/\/?$/,'/')+(p&&/^\d+$/.test(p)&&p!=='1'?'?p='+p:'')
 }
 return u.href
}
export function site(url){
 const h=new URL(url).hostname.replace(/^www\./,'')
 for(const [re,label] of [[/(^|\.)(bilibili\.com|b23\.tv)$/,'哔哩哔哩'],[/(^|\.)(xiaohongshu\.com|xhslink\.com)$/,'小红书'],[/(^|\.)douyin\.com$/,'抖音'],[/(^|\.)github\.com$/,'GitHub'],[/(^|\.)zhihu\.com$/,'知乎']])if(re.test(h))return label
 return h
}
export function item(data){
 if(!data||typeof data.url!=='string')throw Error('收藏缺少链接')
 const url=urlKey(data.url)
 const str=(v,n)=>{if(v==null)return '';if(typeof v!=='string'||v.length>n)throw Error('字段过长或格式错误');return v.trim()}
 const arr=v=>{
   if(v==null)return []
   if(!Array.isArray(v)||v.length>100)throw Error('目录或标签格式错误')
   return [...new Set(v.map(t=>str(t,256)).filter(Boolean))]
 }
 const dirs=arr(data.dirs).map(p=>p.split('/').map(n=>n.trim()).filter(Boolean).join('/')).filter(Boolean)
 if(dirs.some(p=>p.split('/').length>6))throw Error('目录最多六层')
 const ts=v=>Number.isSafeInteger(v)&&v>0&&v<8640000000000000?v:Date.now()
 return {url,title:str(data.title,1024)||site(url),tags:arr(data.tags),dirs,origin:str(data.origin,512)||'拾遗收藏',
   note:str(data.note,20000),quote:str(data.quote,50000),snapshot:str(data.snapshot,100000),star:data.star===true,
   trash:data.trash===true,created:ts(data.created),updated:ts(data.updated)}
}
export function indexRow(r){
 return norm([r.title,r.tags.join(' '),r.note,r.quote,r.origin,r.dirs.join(' '),suggest(r).join(' '),site(r.url),r.url,r.snapshot].join('\n'))
}
export function portable(rows,share=false,folder=''){
 const records=rows.map(r=>{
   if(!share)return r
   const children=r.dirs.filter(p=>p.startsWith(folder+'/'))
   return {url:r.url,title:r.title,tags:r.tags,dirs:folder?(children.length?children:[folder]):r.dirs,origin:'共享目录'}
 })
 return JSON.stringify({format:'shiyi-catalog',version:1,kind:share?'share':'backup',records})
}
export function parseData(s){
 const v=JSON.parse(s)
 if(v?.format==='shiyi-catalog'&&v.version===1&&Array.isArray(v.records))return v.records.map(item)
 if([1,2,3].includes(v?.version)&&Array.isArray(v.clips)){
   const out=[]
   for(const c of v.clips){
     if(!c.url)continue
     out.push(item({title:c.title,url:c.url,origin:'拾遗旧版',quote:c.text||'',note:c.note,
       snapshot:c.transcript?.cues?.map(t=>t.text).join('\n').slice(0,100000),created:c.created,updated:c.updated}))
   }
   if(out.length!==v.clips.length)throw Error('旧库含无网址笔记，请先单独备份。体验版仅迁移带网址的收藏。')
   return out
 }
 throw Error('不支持的文件或版本')
}
export function merge(rows,incoming,overwrite=false){
 const by=new Map(rows.map(r=>[r.url,r]))
 let added=0,skipped=0,changed=0
 for(const v of incoming){
   const r=item(v), old=by.get(r.url)
   if(!old){by.set(r.url,r);added++}
   else if(overwrite&&JSON.stringify(old)!==JSON.stringify(r)){by.set(r.url,r);changed++}
   else skipped++
 }
 return {rows:[...by.values()],added,skipped,changed}
}
export function bookmarks(nodes,parent='浏览器书签'){
 const all=[]
 for(const n of nodes){
   if(n.children)all.push(...bookmarks(n.children,n.title?parent+' / '+n.title:parent))
   else if(n.url){try{all.push(item({title:n.title,url:n.url,created:n.dateAdded,origin:parent}))}catch{}}
 }
 return all
}
// One IndexedDB transaction per update, shared by the library and popup.
let opening
export const events=typeof document!=='undefined'&&ext?new BroadcastChannel('shiyi-catalog'):null
export async function db(fn){
 if(!opening)opening=new Promise((ok,fail)=>{
   const req=indexedDB.open('shiyi-catalog',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('items',{keyPath:'url'})
   req.onsuccess=()=>ok(req.result)
   req.onerror=()=>fail(req.error)
 })
 const conn=await opening
 return new Promise((ok,fail)=>{
   const tx=conn.transaction('items',fn?'readwrite':'readonly')
   const store=tx.objectStore('items'),req=store.getAll()
   let rows,err
   req.onsuccess=()=>{
     try{
       const before=new Map(req.result.map(r=>[r.url,r]))
       rows=fn?fn(req.result):req.result
       if(!fn)return
       for(const row of rows){
         if(before.get(row.url)!==row)store.put(item(row))
         before.delete(row.url)
       }
       for(const url of before.keys())store.delete(url)
     }catch(e){err=e;tx.abort()}
   }
   tx.oncomplete=()=>{if(fn)events.postMessage('change');ok(rows)}
   tx.onabort=()=>fail(err||tx.error||Error('保存失败'))
 })
}
