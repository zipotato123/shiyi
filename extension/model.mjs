import {validateScript,scriptFields,fold} from './transcript.mjs'
export const empty = () => ({sources: [], clips: [], projects: []})
export const uuid = () => crypto.randomUUID()
export const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b)
export function check(ok, message) { if (!ok) throw Error(message) }
export const limits = {url:8192, title:1024, text:100000, note:100000, project:80}
export function address(url) {
  if (!url) return {key:'', site:''}
  check(url.length<=limits.url && /^https?:\/\/[^\s\\]+$/i.test(url) && URL.canParse(url),
    '请填写有效的 http 或 https 链接，或清空链接保存文字')
  const u = new URL(url)
  check(u.hostname && !u.username && !u.password, '请移除链接中的登录凭据')
  if(bilibili(u)) stripTime(u)
  return {key:u.href, site:u.hostname}
}

function bilibili(u){
  return u.hostname==='www.bilibili.com' && /^\/video\/(?:BV[\da-zA-Z]+|av\d+)\/?$/.test(u.pathname)
}
function stripTime(u){
  u.search=u.search.slice(1).split('&').filter(x=>!/^t=\d+(?:\.\d+)?$/.test(x)).join('&')
}
export function jump(c){
  if(!c.url || c.seconds===null) return null
  const u=new URL(c.url)
  if((['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname) && u.pathname==='/watch' && u.searchParams.has('v')) || u.hostname==='youtu.be'){
    u.searchParams.set('t',c.seconds+'s')
    return u.href
  }
  if(!bilibili(u)) return null
  stripTime(u)
  u.search+=(u.search?'&':'?')+'t='+c.seconds
  return u.href
}
export function extract(text){
  const links=text.match(/https?:\/\/[^\s<>"“”‘’《》，。；！？、【】（）]+/gi)||[]
  return [...new Set(links.map(link=>link.replace(/[.,;!?]+$/,'')).filter(link=>{
    try {address(link);return true} catch{return false}
  }))]
}
export function citation({c,projects}){
  return [projects.join('、'),c.note,c.text,c.title,stamp(c.seconds),c.url].filter(Boolean).join(' · ').replace(/[\r\n]+/g,' ')
}

export function save(db, form, original) {
  const {title, url, text, note, seconds, names} = form
  const {key,site} = address(url)
  const transcript=form.transcript
  if(transcript){
    validateScript(transcript)
    check(!text && seconds===null,'文字稿不能同时设置单独时间点')
  }
  check(url || text || note || transcript, '请填写链接、摘录或备注')
  for (const k of ['title','text','note']) check(form[k].length<=limits[k], '标题过长或单段文字超过 10 万字，请缩短后再存')
  const old = original && db.clips.find(c=>c.id===original.id)
  if (original) check(equal(old,original),'这条片段已变动，请关闭编辑后重新打开')
  const now = Date.now()
  check(seconds===null || Number.isInteger(seconds) && seconds>=0 && seconds<36000000,'无效的时间点')
  check(title.trim(),'请填写标题')
  const candidates=db.sources.filter(s=>key?s.key===key:s.id===old?.sourceId && !s.url)
  let source=candidates.find(s=>s.id===old?.sourceId)||candidates[0]
  const same = db.clips.find(c=>c!==old && (key ? candidates.some(s=>s.id===c.sourceId) : !c.url && c.title===title)
    && c.text===text && c.note===note && c.seconds===seconds && equal(c.transcript,transcript))
  check(!(same && old),'已有完全相同的片段，请修改内容或直接编辑那一条')
  const projects = names.map(name=>{
    check(name && name.length<=limits.project,'项目名需在 1 到 80 个字之间')
    let p = db.projects.find(p=>p.name===name && old?.projectIds.includes(p.id)) || db.projects.find(p=>p.name===name)
    if (!p) db.projects.push(p={id:uuid(),name})
    p.used=now
    return p.id
  })
  const projectIds=[...new Set([...(same?.projectIds||[]),...projects])]
  if(same){
    const added = projectIds.length>same.projectIds.length
    if(added) Object.assign(same,{projectIds, updated:now})
    return {duplicate:true,added,clip:same}
  }
  if(!source) db.sources.push(source={id:uuid(),title,url,key,site,created:now,updated:now})
  if (old && old.sourceId===source.id) {
    source.title=title
    source.updated=now
  }
  const clip={id:old?.id||uuid(),sourceId:source.id,title,url,text,note,seconds,projectIds,
    created:old?.created??now,updated:now}
  if(transcript)clip.transcript=transcript
  if (old) db.clips.splice(db.clips.indexOf(old),1,clip)
  else db.clips.push(clip)
  if(old) prune(db,old.sourceId)
  return {clip}
}
export function prune(db,id){
  if(!db.clips.some(c=>c.sourceId===id)) db.sources=db.sources.filter(s=>s.id!==id)
}
export function remove(db,clip){
  const i=db.clips.findIndex(c=>c.id===clip.id)
  check(i>=0 && equal(db.clips[i],clip),'记录已变动，请刷新后重试')
  db.clips.splice(i,1)
  prune(db,clip.sourceId)
}
export function stamp(seconds) {
  if(seconds==null) return ''
  const parts=[Math.floor(seconds/60)%60,seconds%60]
  if(seconds>=3600) parts.unshift(Math.floor(seconds/3600))
  return parts.map(n=>String(n).padStart(2,'0')).join(':')
}
export function parseTime(value){
  if(!value) return null
  check(/^(?:\d{1,4}:[0-5]\d:|\d{1,6}:)[0-5]\d$/.test(value) || /^\d{1,8}$/.test(value),'时间示例 02:14、1:02:14 或整数秒')
  const n=value.split(':').reduce((t,p)=>t*60+Number(p),0)
  check(n<36000000,'时间超出范围')
  return n
}
export const kind=c=>c.transcript?'视频文字稿':c.seconds!==null?'时间点':!c.url?'纯文字':c.text?'网页摘录':'链接'
export const norm=fold
export function index(db,recent={}){
  const names=new Map(db.projects.map(p=>[p.id,p.name]))
  const sites=new Map(db.sources.map(s=>[s.id,s.site]))
  const groups=new Map()
  const entries=db.clips.map(c=>{
    const projects=c.projectIds.map(id=>names.get(id)), site=sites.get(c.sourceId)
    const fields=[c.note,projects.join(' '),c.text,c.title,site,stamp(c.seconds)]
    if(c.transcript)fields.push(...scriptFields(c.transcript))
    const row={c,projects,site,fields:fields.map(norm),type:kind(c)}
    if (!groups.has(c.sourceId)) groups.set(c.sourceId,[])
    groups.get(c.sourceId).push(row)
    return row
  })
  const last=c=>Math.max(c.updated,Number(recent[c.id])||0)
  entries.sort((a,b)=>last(b.c)-last(a.c))
  return {entries,groups}
}
export function search(entries,query) {
  const q=norm(query.trim()).replace(/\s+/g,' ')
  const terms=[...new Set(q.split(' ').filter(Boolean))]
  if(!q) return {hits:entries,marks:[]}
  const variants=terms.map(t=>{
    const grams=[]
    if (/^\p{Script=Han}{3,}$/u.test(t)) {
      const chars=[...t]
      for(let j=1;j<chars.length;j++) grams.push(chars[j-1]+chars[j])
    }
    return {t,grams}
  })
  const weights=[8,8,5,3,1,6,5,6]
  const ranked=[]
  outer: for(const entry of entries){
    const f=entry.fields
    let score=0
    for(const {t,grams} of variants) {
      let best=0
      for(let i=0;i<f.length;i++) if(f[i].includes(t)) best=Math.max(best,weights[i])
      if(best) score+=100+best
      else if(grams.length && grams.every(g=>f.some(s=>s.includes(g)))) score+=1
      else continue outer
    }
    if(terms.length>1 && f.some(s=>s.includes(q))) score+=50
    ranked.push({entry,score})
  }
  ranked.sort((a,b)=>b.score-a.score)
  return {hits:ranked.map(r=>r.entry),marks:variants.flatMap(({t,grams})=>[t,...grams])}
}
