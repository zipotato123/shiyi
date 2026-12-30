import {item,parseData,portable} from './core.mjs'
const limit=64*1024*1024
export async function unpack(file){
 if(file.size>limit)throw Error('请使用 64 MiB 以内的文件')
 const magic=new Uint8Array(await file.slice(0,2).arrayBuffer())
 const gzip=magic[0]===31&&magic[1]===139
 const reader=(gzip?file.stream().pipeThrough(new DecompressionStream('gzip')):file.stream()).getReader()
 const parts=[]
 let size=0
 while(true){
   const {done,value}=await reader.read()
   if(done)break
   size+=value.length
   if(size>limit){await reader.cancel();throw Error('解压后超过 64 MiB')}
   parts.push(value)
 }
 const s=await new Blob(parts).text()
 if(/^\s*</.test(s)){
   // Only read bookmark anchor text and folder headings. Never insert imported markup.
   const out=[],stack=[],d=document.createElement('textarea')
   const decode=t=>{d.innerHTML=t.replace(/</g,'&lt;');return d.value}
   let folder=''
   for(const m of s.matchAll(/<H3\b[^>]*>(.*?)<\/H3>|<DL\b[^>]*>|<\/DL>|<A\b([^>]+)>(.*?)<\/A>/gis)){
     if(m[1]!=null)folder=decode(m[1])
     else if(m[2]!=null){
       const a=m[2].match(/(?:^|\s)href\s*=\s*["']([^"']+)["']/i)
       if(!a)continue
       try{out.push(item({url:decode(a[1]),title:decode(m[3]),origin:['浏览器书签',...stack.filter(Boolean)].join(' / '),created:+m[2].match(/add_date="(\d+)"/i)?.[1]*1000}))}catch{}
     }else if(/^<\//.test(m[0]))stack.pop()
     else{stack.push(folder);folder=''}
   }
   return out
 }
 return parseData(s)
}
export async function pack(list,share,folder){
 const f=new Blob([portable(list,share,folder)])
 if(f.size>limit)throw Error('超过 64 MiB，建议分目录导出')
 const blob=await new Response(f.stream().pipeThrough(new CompressionStream('gzip'))).blob()
 const a=document.createElement('a')
 a.download='拾遗-'+(share?folder.replace(/[\\/:*?"<>|]/g,'-').slice(0,80):'个人收藏库')+'-'+new Date().toISOString().slice(0,10)+'.shiyi'
 a.href=URL.createObjectURL(blob);a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),20000)
}
