export const methods={track:'网页字幕',file:'字幕文件',ai:'本地 AI',screen:'画面识别'}
export const maxCues=20000
export const maxChars=1000000
const cap=360000000 // 100 hours, milliseconds
function ensure(ok,msg='字幕时间、文字或格式不正确'){
  if(!ok)throw Error(msg)
}
export function validateScript(script){
  ensure(script && typeof script==='object' && Object.keys(script).length===3 &&
    typeof script.method==='string' && Object.hasOwn(methods,script.method) &&
    Number.isInteger(script.video) && script.video>=0 && script.video<1000)
  const {cues}=script
  ensure(Array.isArray(cues) && cues.length>0 && cues.length<=maxCues,'每份文字稿需有 1 至 20000 句字幕')
  let last=-1,chars=0
  for(const cue of cues){
    ensure(cue && Object.keys(cue).length===3 && Number.isSafeInteger(cue.start) &&
      Number.isSafeInteger(cue.end) && cue.start>=0 && cue.start>=last && cue.end>cue.start && cue.end<=cap)
    ensure(typeof cue.text==='string' && cue.text.trim() && cue.text.length<=10000)
    last=cue.start
    chars+=cue.text.length
  }
  ensure(chars<=maxChars,'文字稿超过 100 万字，请分段导入')
  return script
}
export function scriptFrom(cues,method='file',video=0){
  return validateScript({method,video,cues:cues.slice().sort((a,b)=>a.start-b.start)})
}

export function clock(ms,full=false){
  const n=Math.floor(ms/1000)
  const parts=[Math.floor(n/60)%60,n%60]
  if(full || n>=3600)parts.unshift(Math.floor(n/3600))
  return parts.map(x=>String(x).padStart(2,'0')).join(':')+(full?','+String(ms%1000).padStart(3,'0'):'')
}
export function time(text){
  const match=/^(?:(\d{1,3}):)?(\d{1,2}):([0-5]\d)(?:[,.](\d{1,3}))?$/.exec(text)
  ensure(match && +match[2]<60,'字幕时间格式错误')
  return ((+(match[1]||0)*60 + Number(match[2]))*60 + Number(match[3]))*1000+Number((match[4]||'').padEnd(3,'0'))
}
export function clean(text){
  return text.replace(/<\/?(?:c|i|b|u|ruby|rt|v|lang|font)(?:[ .][^<>]*)?>|<\d[\d:.]*>/gi,'')
    .replace(/&(amp|lt|gt|nbsp|quot);/g,(_,s)=>({amp:'&',lt:'<',gt:'>',nbsp:' ',quot:'"'}[s]))
    .trim()
}
export function parseCaptions(input,method='file',video=0,offset=0){
  ensure(typeof input==='string' && input.length<=8000000,'字幕文件过大')
  const data=input.replace(/^\uFEFF/,'').replace(/\r+\n?/g,'\n').trim()
  let cues=[]
  if(data.startsWith('{')){
    let bcc
    try{bcc=JSON.parse(data)}catch{throw Error('BCC 文件不是有效 JSON')}
    ensure(Array.isArray(bcc?.body),'未找到 BCC 字幕列表')
    cues=bcc.body.map(x=>{
      ensure(Number.isFinite(x?.from) && Number.isFinite(x.to) && typeof x.content==='string')
      return {start:Math.round(x.from*1000)+offset,end:Math.round(x.to*1000)+offset,text:x.content.trim()}
    })
  }else{
    for(const block of data.split(/\n[ \t]*\n+/)){
      if(/^(?:WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/.test(block))continue
      const lines=block.trim().split('\n')
      if(!lines[0].includes('-->'))lines.shift()
      const match=lines.shift()?.trim().match(/^(\S+)\s*-->\s*(\S+)(?:\s+.*)?$/)
      ensure(match && !lines.some(s=>s.includes('-->')),'请检查 SRT 或 VTT 格式，字幕之间需要空行')
      const text=clean(lines.join('\n'))
      if(text)cues.push({start:time(match[1])+offset,end:time(match[2])+offset,text})
    }
  }
  return scriptFrom(cues,method,video)
}
export function exportScript(script,format='txt'){
  return script.cues.map(({start,end,text},i)=>format==='srt'
    ?(i+1)+'\n'+clock(start,true)+' --> '+clock(end,true)+'\n'+text.replace(/\n\s*\n/g,'\n')
    :'['+clock(start)+'] '+text).join(format==='srt'?'\n\n':'\n')+'\n'
}

export const fold=text=>text.normalize('NFKC').toLowerCase()
export function scriptFields({cues}){
  return [cues.map(c=>c.text).join(' ').replace(/(?<=\p{Script=Han})\s+(?=\p{Script=Han})/gu,''),
    cues.map(c=>clock(c.start)).join(' ')]
}
// Include the two adjacent lines when a search term straddles a caption boundary.
export function matching(cues,terms){
  if(!terms.length)return cues
  const matches=[]
  let previous='',prevHit=false
  for(let i=0;i<cues.length;i++){
    const cue=cues[i],line=fold(cue.text)
    const hit=terms.some(t=>line.includes(t)||clock(cue.start).includes(t))
    const split=previous && terms.some(t=>!previous.includes(t)&&!line.includes(t)&&(previous+line).includes(t))
    if(split&&!prevHit)matches.push(cues[i-1])
    if(hit||split)matches.push(cue)
    previous=line
    prevHit=hit||split
  }
  return matches
}
