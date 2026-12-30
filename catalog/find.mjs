import {norm,site} from './core.mjs'

// Small, offline vocabulary. Unlisted terms must still match literally.
const groups=[
 ['黑影','黑色阴影','黑斑','阴影发黑','表面发黑','黑块'],
 ['法线','normals','normal map'],['几何节点','geometry nodes'],['倒角','bevel'],
 ['材质','material'],['贴图','纹理','texture'],['灯光','布光','lighting'],
 ['渲染','rendering'],['建模','modeling'],['三维','3d'],['大模型','llm','语言模型'],
 ['人工智能','ai'],['提示词','prompt'],['编程','写代码'],['配色','色彩搭配'],
 ['字体','字型'],['小红书','xhs','xiaohongshu'],['b站','哔哩哔哩','bilibili'],
 ['抖音','douyin'],['照片','相片'],['调色','色彩校正'],['快捷键','热键']
]
const aliases=new Map(groups.flatMap(g=>g.map(t=>[t,g])))
const patterns=[...aliases.keys(),'表面','模型','怎么','解决','出现','为什么','如何','修复','去掉','有个','怎么办','教程','里面','处理']
 .sort((a,b)=>b.length-a.length)
const pieces=new RegExp(patterns.map(t=>/^[a-z ]+$/.test(t)?'\\b'+t+'\\b':t).join('|'),'gu')
const fillers=/^(?:怎么|解决|出现|为什么|如何|修复|去掉|有个|怎么办|教程|里面|处理|表面|模型|[的了有在上里是我把]+)$/
export function termsFor(raw){
 const text=norm(raw)
 const tokens=[]
 function add(s){if(s)tokens.push(s)}
 for(const part of text.replace(/geometry nodes|normal map/g,t=>t.replace(' ','_')).split(/[\s，。？！,!?、]+/)){
   if(!part)continue
   const chunk=part.replace(/geometry_nodes|normal_map/g,t=>t.replace('_',' '))
   if(aliases.has(chunk)){add(chunk);continue}
   let last=0
   for(const m of chunk.matchAll(pieces)){
     add(chunk.slice(last,m.index));add(m[0]);last=m.index+m[0].length
   }
   add(chunk.slice(last))
 }
 const meaningful=tokens.filter(t=>!fillers.test(t))
 return [...new Set(meaningful.length?meaningful:tokens.length?tokens:[text])]
}
export function documentFor(r,paths){
 const fields=[['标题',r.title,12],['标签',r.tags.join(' '),10],['备注',r.note,9],
 ['摘录',r.quote,8],['目录',paths.join(' · '),7],['来源',site(r.url)+' '+r.origin,6],
 ['正文',r.snapshot,4],['网址',r.url,2]]
 return fields.filter(([,s])=>s).map(([label,s,w])=>({label,text:norm(s),w}))
}
export function lookup(doc,terms,phrase){
 let score=0,clue=null
 const words=[]
 for(const term of terms){
   let best=null
   const alternatives=aliases.get(term)||[term]
   for(const f of doc){
     for(const word of alternatives){
       const at=f.text.indexOf(word)
       if(at<0)continue
       const value=f.w+(term===word?4:0)
       if(!best||best.value<value)best={...f,word,at,value}
     }
   }
   if(!best)return null
   score+=best.value
   words.push(best.word)
   if(!clue||clue.label==='标题'||best.label!=='标题'&&best.w>clue.w)clue=best
 }
 if(doc[0].text.includes(phrase))score+=20
 return {score,words,clue}
}
export function neighbors(row,live,paths){
 const here=paths.get(row)||[]
 const tags=new Set(row.tags.map(norm))
 return live.filter(r=>r!==row&&!r.trash).map(r=>{
   const common=r.tags.filter(t=>tags.has(norm(t)))
   const shared=(paths.get(r)||[]).filter(p=>p!=='待归类'&&here.includes(p))
     .sort((a,b)=>b.split('/').length-a.split('/').length)
   const depth=shared.length?shared[0].split('/').length:0
   const score=common.length*5+depth*3
   return {r,score,why:common.length?'共同标签 · '+common.join('、'):'同一目录 · '+shared[0]}
 }).filter(x=>x.score).sort((a,b)=>b.score-a.score||b.r.created-a.r.created).slice(0,3)
}
