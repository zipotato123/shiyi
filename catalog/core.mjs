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
 ['生活与旅行',/旅行|旅游|出游|徒步|自驾|游记|穷游|民宿|酒店|景点|路线|自由行|citywalk|露营|度假|签证|机票|收纳|家居|清洁|生活技巧|生活妙招|租房|宠物|猫咪|狗狗|养猫|养狗|穿搭|护肤|美妆|化妆|发型/i,[]],
 ['数码与硬件',/数码|平板|手机|电脑|显示器|屏幕|笔记本|显卡|装机|主机|主板|耳机|键盘|鼠标|音箱|芯片|处理器|路由器|充电|续航|散热|硬盘|内存条|跑分|外设|无人机|打印机|智能手表|iphone|ipad|macbook|airpods|redmi|android|骁龙|天玑|华为|小米|荣耀手机|rtx\s?\d|英伟达|amd\b|\b(cpu|gpu|nas|ssd|intel|nvidia|pc|ios)\b/i,
 [['电脑硬件',/电脑|装机|显卡|主机|主板|rtx|cpu|gpu/i],['移动设备',/手机|平板|iphone|ipad|android/i]]],
 ['游戏与电竞',/游戏|电竞|手游|网游|单机|实况|速通|通关|打法|上分|出装|配队|抽卡|副本|开荒|联机|原神|米哈游|星穹铁道|崩铁|明日方舟|鸣潮|绝区零|黑神话|艾尔登|王者荣耀|英雄联盟|三角洲行动|无畏契约|塞尔达|我的世界|泰拉瑞亚|荒野大镖客|怪物猎人|宝可梦|steam|playstation|nintendo|\b(lol|cs2|gta\d?|valorant|minecraft|ps5|xbox|switch)\b/i,[]],
 ['影视与动漫',/电影|影视|电视剧|影评|剧评|美剧|日剧|韩剧|纪录片|综艺|短剧|预告片|片段|混剪|番剧|新番|动漫|漫画|国漫|二次元|动画片|名场面|漫威|好莱坞|豆瓣|netflix|imdb|anime/i,[]],
 ['音乐与声音',/音乐|翻唱|歌曲|新歌|歌单|演唱会|现场版|乐队|吉他|钢琴|唱歌|声乐|乐理|编曲|作曲|伴奏|混音|配音|音效|音频|播客|纯享|说唱|网易云|spotify|\b(music|song|bgm|mv|livehouse|vocal|remix|podcast)\b/i,[]],
 ['学习与考试',/考研|考公|考编|上岸|国考|高考|中考|大学|高中|初中|小学|考试|真题|刷题|备考|复习|四六级|英语|英文|口语|外语|日语|韩语|背单词|雅思|托福|留学|论文|文献|毕业|答辩|数学|高数|微积分|线性代数|概率论|公开课|学习方法|学习计划|english|ielts|toefl|coursera/i,[]],
 ['办公与效率',/办公|效率|工作流|快捷键|笔记软件|知识管理|知识库|思维导图|幻灯片|表格|文档|排程|日程|时间管理|任务管理|obsidian|notion|飞书|语雀|石墨文档|金山文档|excel|powerpoint|\b(word|ppt|wps|pdf|office|markdown)\b/i,[]],
 ['实用工具',/开源工具|开源项目|软件|浏览器|脚本|扩展程序|油猴|下载器|网站推荐|宝藏网站|工具箱|自动化|重装系统|系统优化|服务器|远程桌面|私有云|网盘|windows|macos|linux|chrome|firefox|docker|tampermonkey|webdav/i,[]],
 ['美食与烹饪',/美食|菜谱|食谱|家常菜|做饭|厨房|料理|烹饪|烘焙|早餐|晚餐|午餐|下饭|小吃|探店|火锅|烧烤|蛋糕|面包|牛排|红烧|炒饭|咖啡|奶茶|调酒|甜品|recipe|cooking/i,[]],
 ['运动与健康',/健身|运动|跑步|减脂|增肌|瑜伽|拉伸|力量训练|体能|腹肌|深蹲|引体向上|羽毛球|乒乓球|足球|篮球|游泳|骑行|体育|健康|医学|医生|养生|睡眠|营养|康复|减肥|体态|颈椎|肩颈|nba\b|workout|fitness/i,[]],
 ['职场与商业',/职场|求职|简历|面试|招聘|实习|找工作|薪资|副业|创业|商业|创业|接单|自由职业|自媒体|内容运营|账号运营|涨粉|变现|营销|品牌策划|电商|带货|小店|跨境|理财|基金|股票|金融|投资|经济|商业模式|生意|赚钱|财报/i,[]],
 ['人文与科普',/科普|科学|历史|人文|文化|哲学|心理|社会|政治|战争|军事|地理|物理|化学|生物|宇宙|航天|天文|百科|博物馆|考古|文学|读书|阅读|书单|书评|小说|写作|诗词|演讲|访谈|冷知识|维基|wikipedia|science|history/i,[]],
 ['汽车与出行',/汽车|新能源车|电动车|摩托|试驾|驾考|驾照|科目[二三四]|停车|车评|买车|二手车|特斯拉|比亚迪|小米su7|高铁|航空/i,[]],
 ['兴趣与手作',/手工|手作|折纸|木工|雕刻|刺绣|编织|钩针|拼装|手办|高达|乐高|园艺|养花|钓鱼|魔术|书法|舞蹈|跳舞|diy\b/i,[]]
]
const moreTerms=[
 ['三维设计',/搅拌机|拓扑|法线|几何节点|着色器|贴图|纹理|布尔运算|绑定骨骼|骨骼绑定|角色绑定|雕刻笔刷|三渲二|次世代|动作捕捉|虚幻引擎|材质球|硬表面|场景搭建|灯光|布光|3ds\s?max|unreal|unity|ue[45]|zbrush|cinema\s?4d|substance|octane|cycles|eevee|hdri|v-?ray|rhino|grasshopper|lumion|enscape|twinmotion|mixamo|polyhaven|sketchfab|shading|shader|texture|rendering|modeling/i],
 ['建筑设计',/建筑学|环艺|城规|城市规划|空间规划|园林|室内|装修|户型|平面图|剖面图|轴测图|效果图|施工图|分析图|总平面|展板|别墅|建造|建构|建筑师|autocad|archviz|architecture|\b(cad|bim)\b/i],
 ['设计灵感',/平面|海报|插画|绘画|画画|绘制|素描|速写|水彩|原画|板绘|画师|配图|美术|字体|视觉|图形|排版|版式|图标|交互|动效|排字|矢量|作品集|图案|photoshop|procreate|indesign|canva|pinterest|ui设计|ps教程|\b(ui|ux|logo|ps|design|art|font|drawing)\b/i],
 ['AI 工具',/生成式|智能体|文生图|图生视频|文生视频|生图|生视频|训练模型|神经网络|机器视觉|智谱|通义|豆包|可灵|即梦|扣子空间|智能助手|大语言模型|deepseek|gemini|claude|gpt[-\d]|codex|copilot|cursor|openclaw|stable diffusion|aigc|qwen|chatbot|vibe coding|\b(agent|agents|mcp|lora|rag|prompt|llama|sdxl|dify)\b/i],
 ['开发技术',/后端|全栈|算法|程序员|编译|架构师|数据库|数据结构|小程序|源码|开源库|框架|爬虫|数据分析|写代码|搭建网站|前端|自建服务|vite\b|flutter|node\.?js|vue\.?js|gitlab|sqlite|mysql|postgres|leetcode|vscode|c\+\+|\b(git|java|php|golang|vue|swift|kotlin|sql|android studio)\b/i],
 ['摄影与后期',/视频教程制作|视频创作|短视频|拍照|修图|运镜|镜头|相机|构图|人像|影像|字幕|转场|特效|航拍|剪映|调色|视频导出|动画制作|关键帧|分镜|达芬奇|索尼|佳能|尼康|富士|after effects|premiere|davinci|final cut|capcut|vlog|cinematic|\b(ae|pr|lut)\b/i]
]
const generic=[
 ['数码与硬件',/选购|测评|评测|横评|开箱|性价比|购买指南/],
 ['实用工具',/工具|插件|安装|配置|下载|资源|素材|模板|合集包|导航站|客户端|免费版/],
 ['学习与考试',/教程|课程|入门|教学|干货|从零|零基础|自学|笔记|讲义|指南|速成|速学|培训|学习|攻略|方法论|技巧|实战|详解|公开课|tutorial|guide\b/i],
 ['影视与动漫',/娱乐|搞笑|沙雕|整活|爆笑|搞笑视频|鬼畜|脱口秀|相声|小品/]
]
function detect(value){
 const text=norm(value).replace(/[_|·-]*\s*(哔哩哔哩|bilibili|小红书|抖音|知乎|youtube|全网独播|你的视频就是我的视频)[\s_|·-]*$/g,'')
 const hits=new Map()
 for(const [name,re] of [...topics,...moreTerms]){
   const match=text.match(re)
   if(match&&!hits.has(name))hits.set(name,match[0])
 }
 if(hits.has('建筑设计')&&!/平面设计|视觉设计|设计灵感|排版|作品集|海报|[uU][iI]设计/.test(text))hits.delete('设计灵感')
 if(hits.has('三维设计')&&hits.get('设计灵感')==='设计')hits.delete('设计灵感')
 return [...hits].slice(0,3)
}
export function classify(r){
 const title=norm(r.title)
 const origin=r.origin.replace(/^浏览器书签(?:\s*\/\s*)?/,'')
 const sources=[['标题',title],['标签',r.tags.join(' ')],['原目录',origin],['备注与摘录',r.note.slice(0,300)+' '+r.quote.slice(0,300)]]
 for(const [source,text] of sources){
   const hits=detect(text)
   if(hits.length)return {dirs:hits.map(h=>h[0]),reason:source+'含「'+hits[0][1]+'」'}
 }
 const fallback=generic.find(([,re])=>re.test(title))
 if(fallback)return {dirs:[fallback[0]],reason:'标题含「'+title.match(fallback[1])[0]+'」'}
 for(const [source,text] of [['网站',site(r.url)],['正文',r.snapshot.slice(0,600)]]){
   const hit=detect(text)[0]
   if(hit)return {dirs:[hit[0]],reason:source+'含「'+hit[1]+'」'}
 }
 const folder=r.origin.split(' / ').at(-1).trim()
 if(r.origin.includes(' / ')&&folder.length<=36&&folder&&!/默认|其他|其它|未分类|未归类|待归类|书签栏|收藏夹栏|移动设备|书签工具栏|我的收藏|稍后|全部|^(收藏|书签|favorites|bookmarks|stars|杂项|临时)$/i.test(folder)&&!/[\/,，、]/.test(folder)){
   return {dirs:[folder],reason:'沿用原收藏夹名称'}
 }
 return {dirs:[],reason:'暂无匹配主题'}
}
export function suggest(r){
 return classify(r).dirs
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
   const popular=new Map()
   for(const r of group)if(!r.dirs.length)for(const t of r.tags){
     if(t.length>24||t.includes('/')||norm(t)===norm(name)||subs.some(([s])=>norm(s)===norm(t)))continue
     if(!popular.has(t))popular.set(t,[])
     popular.get(t).push(r)
   }
   for(const [tag,hits] of [...popular].sort((a,b)=>b[1].length-a[1].length).slice(0,6)){
     if(hits.length>=5&&hits.length<group.size)hits.forEach(r=>add(name+'/'+tag,r))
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
