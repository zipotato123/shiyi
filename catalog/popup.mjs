import {db,item,merge,urlKey} from './core.mjs'
import {icons} from './icons.mjs'
icons()
const $=id=>document.getElementById(id), save=$('save'),tip=$('tip')
$('library').onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL('library.html')})
function capture(expected,batch){
 if(location.href!==expected)return null
 if(batch){
   const rows=[]
   const seen=new Set()
   for(const a of document.querySelectorAll('a[href*="/video/BV"]')){
     const url=new URL(a.href)
     if(url.hostname!=='www.bilibili.com'||!a.getClientRects().length||seen.has(url.pathname))continue
     const title=(a.title||a.querySelector('img')?.alt||a.innerText).trim()
     if(!title||title.length<3||/^[0-9:\s]+$/.test(title))continue
     rows.push({title,url:url.href,origin:'哔哩哔哩 / '+document.title.slice(0,160)})
     seen.add(url.pathname)
   }
   return rows
 }
 const quote=window.getSelection()?.toString().trim().slice(0,50000)||''
 const main=document.querySelector('article,main,[role=main]')
 const snapshot=(main?.innerText||document.querySelector('meta[name=description]')?.content||'').trim().slice(0,40000)
 return {quote,snapshot}
}
async function init(){
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
 $('page').textContent=tab.title
 const url=urlKey(tab.url)
 const read=async batch=>(await chrome.scripting.executeScript({target:{tabId:tab.id},func:capture,args:[tab.url,batch]}))[0].result
 let old=(await db()).find(r=>r.url===url)
 save.disabled=false
 save.textContent=old?(old.trash?'从回收站恢复':'已收藏 · 追加选中摘录'):'收藏当前页'
 tip.textContent='保存链接、选中文字与可用正文摘要，仅存本机。'
 save.onclick=async()=>{
   save.disabled=true
   try{
     const data=await read(false).catch(()=>null)
     if(!data&&(await chrome.tabs.get(tab.id)).url!==tab.url)throw Error('页面已切换，请重新打开拾遗')
     let msg=''
     await db(rows=>{
       old=rows.find(r=>r.url===url)
       if(!old){
         msg=data?'已收藏':'已保存链接，当前页面不可读取'
         return [...rows,item({url,title:tab.title.slice(0,1024),...data})]
       }
       const extra=data?.quote&&!old.quote.includes(data.quote)?data.quote:''
       msg=old.trash?'已恢复':extra?'已追加摘录':'链接已在知识库'
       return rows.map(r=>r===old?item({...r,trash:false,quote:[old.quote,extra].filter(Boolean).join('\n'),updated:Date.now()}):r)
     })
     save.textContent='已收藏';tip.textContent=msg
   }catch(e){save.disabled=false;tip.textContent=e.message}
 }
 const u=new URL(url)
 if(u.hostname==='space.bilibili.com'&&/\/(favlist|fav)(\/|$)/.test(u.pathname)){
   const batch=$('batch');batch.hidden=false
   batch.onclick=async()=>{
     try{
       const entries=(await read(true)).map(item)
       if(!entries.length)throw Error('本页没有识别到已加载的视频链接')
       const box=$('preview');box.replaceChildren()
       tip.textContent='仅列出当前页面已加载的视频链接，可能包含推荐内容。勾选需要的条目。'
       const checks=entries.map(r=>{
         const label=document.createElement('label'),input=document.createElement('input')
         input.type='checkbox';label.append(input,r.title);box.append(label);return input
       })
       const add=document.createElement('button');add.textContent='导入勾选项';add.className='primary';box.append(add)
       add.onclick=async()=>{
         try{
           let result
           await db(list=>{result=merge(list,entries.filter((_,i)=>checks[i].checked));return result.rows})
           tip.textContent='新增 '+result.added+' 条，跳过 '+result.skipped+' 条';box.replaceChildren()
         }catch(e){tip.textContent=e.message}
       }
     }catch(e){tip.textContent=e.message}
   }
 }
}
init().catch(()=>{save.hidden=true;tip.textContent='请在普通网页上使用收藏功能。'})
