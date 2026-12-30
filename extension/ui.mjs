import {clock,matching,methods} from './transcript.mjs'
import {index,search,norm,stamp,jump,citation} from './model.mjs'
export const $=s=>document.querySelector(s)
export function el(tag,cls='',value=''){
  const n=document.createElement(tag)
  n.className=cls
  n.textContent=value
  return n
}
export function button(label,fn,cls=''){
  const b=el('button',cls,label)
  b.type='button'
  b.onclick=async e=>{try{await fn(e)}catch(err){report(err)}}
  return b
}
let timer
export function notify(msg,...actions){
  clearTimeout(timer)
  if(!actions.length)timer=setTimeout(()=>$('#notice').replaceChildren(),4000)
  $('#notice').replaceChildren(msg,...actions)
}
export function report(err){notify(err.message||String(err))}
export const go=url=>chrome.tabs.create({url})
export const library=()=>go(chrome.runtime.getURL('library.html'))

export function icon(name){
  const paths={
    edit:'M4 20l5-1L20 8l-4-4L5 15z M13 7l4 4',
    delete:'M4 7h16M9 4h6M6 7l1 13h10l1-13M10 10v7m4-7v7',
    folder:'M3 6q0-1 1-1h5l2 2h9q1 0 1 1v10q0 1-1 1H4q-1 0-1-1z',
    stack:'M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4',
    inbox:'M3 13l3-8h12l3 8v6H3z M3 13h6l1 2h4l1-2h6',
    copy:'M9 9h11v12H9z M5 16H4V4h11v1',
    clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
    backup:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    close:'M6 6l12 12M6 18 18 6',
    plus:'M5 12h14M12 5v14'
  }
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  const path=document.createElementNS(svg.namespaceURI,'path')
  path.setAttribute('d',paths[name])
  svg.append(path)
  return svg
}
export function action(label,svg,fn,cls='quiet',only=false){
  const b=button(only?'':label,fn,cls)
  b.title=label
  b.setAttribute('aria-label',label)
  b.prepend(icon(svg))
  return b
}

export function marked(value,marks,cls='',short=false){
  const node=el('div',cls)
  let text=value
  if(!marks.length){
    node.textContent=short && value.length>220?value.slice(0,220)+'…':value
    return node
  }
  let flat=norm(value)
  if(short && value.length>220){
    let from=marks.map(t=>flat.indexOf(t)).filter(i=>i>=0).sort((a,b)=>a-b)[0]||0
    from=Math.max(0,from-58)
    text=(from?'…':'')+value.slice(from,from+220)+(value.length>from+220?'…':'')
    flat=norm(text)
  }
  // Map folded characters back to the original full-width text.
  const offsets=[]
  let pos=0
  for(const c of text){
    for(let i=0;i<norm(c).length;i++) offsets.push(pos)
    pos+=c.length
  }
  offsets.push(pos)
  let end=0
  for(let i=0;i<flat.length;){
    const t=marks.find(t=>flat.startsWith(t,i))
    if(!t){i++;continue}
    const a=offsets[i],b=offsets[i+t.length]
    if(b>a && a>=end){
      node.append(text.slice(end,a),el('mark','',text.slice(a,b)))
      end=b
    }
    i+=t.length
  }
  node.append(text.slice(end))
  return node
}
export async function copy(value){
  try{
    await navigator.clipboard.writeText(value)
    notify('已复制到剪贴板')
  }catch{
    const area=el('textarea')
    area.value=value
    notify('请按 Ctrl+C 手动复制',area,button('关闭',()=>notify('')))
    area.select()
  }
}
function recent(){
  try{return JSON.parse(localStorage.getItem('recent')||'{}')}catch{return {}}
}
export const catalog=db=>index(db,recent())
function visit(c,url){
  try{
    const times=Object.entries(recent()).filter(([id])=>id!==c.id).slice(-199)
    localStorage.setItem('recent',JSON.stringify(Object.fromEntries([...times,[c.id,Date.now()]])))
  }catch{}
  return go(url)
}
function card(row,marks,opts,nested=false){
  const {c,projects,site,type}=row, time=stamp(c.seconds), target=jump(c)
  const node=el('article',nested?'nested':'')
  const head=el('div','meta')
  head.append(el('span','kind',type))
  if(time){
    const b=action(target?'尝试从此处播放':'复制时间后手动定位','clock',()=>target?visit(c,target):copy(time),'stamp')
    b.lastChild.textContent=time+(target?' ↗':' · 复制')
    head.append(b)
    if(target)head.append(action('复制时间','copy',()=>copy(time),'quiet',true))
  }
  for(const name of projects) head.append(marked(name,marks,'tag'))
  const date=new Date(c.updated)
  head.append(el('time','',date.toLocaleDateString('zh-CN')))
  node.append(head)
  function block(key,cls){
    const value=c[key]
    if(!value)return
    const holder=el('div',cls)
    const content=marked(value,marks,'prose',true)
    if(key==='note')holder.append(el('small','','备注'))
    holder.append(content)
    if(value.length>220){
      let more=false
      holder.append(button('展开全文',e=>{
        more=!more
        content.replaceChildren(...marked(value,marks,'',!more).childNodes)
        e.currentTarget.textContent=more?'收起':'展开全文'
      },'quiet'))
    }
    node.append(holder)
  }
  if(c.transcript){
    const {cues,method}=c.transcript
    const matched=matching(cues,marks)
    const lines=matched.length?matched:cues
    const term=marks.length && matched.length ? marks.filter(t=>lines.some(l=>norm(l.text).includes(t)||clock(l.start).includes(t))).slice(0,8).join(' '):''
    const display=(ms,guide=false)=>{
      if(opts.timeline)return opts.timeline(row,ms,term,guide?{kind:'auto'}:null)
      const params=new URLSearchParams({script:c.id,q:term})
      if(guide)params.set('guide','1')
      if(ms!=null)params.set('ms',ms)
      return go(chrome.runtime.getURL('library.html#'+params))
    }
    head.prepend(el('span','tag',methods[method]))
    const excerpt=el('div','cueSample')
    for(const cue of lines.slice(0,marks.length?3:2)){
      const p=el('div','previewLine')
      p.append(button(clock(cue.start),()=>display(cue.start),'stamp'),marked(cue.text,marks,'speech',true))
      excerpt.append(p)
    }
    const label=marks.length&&matched.length?'查看 '+matched.length+' 句匹配':'查看全文 · '+cues.length+' 句'
    excerpt.append(button(label+'  →',()=>display(null),'openScript quiet'))
    excerpt.append(button(method==='screen'?'查看对比表':'查看攻略',()=>display(null,true),'openGuide quiet'))
    node.append(excerpt)
  }
  block('text','excerpt')
  block('note','note')
  if(!c.text && !c.note && !c.transcript) node.append(el('p','muted',time?'仅保存了时间和来源':'仅保存了链接'))
  const foot=el('div','origin')
  const src=c.url?button('',()=>visit(c,c.url),'source'):el('div','source')
  src.append(marked(c.title,marks,'sourceTitle'))
  if(c.url){
    src.title=c.title+'\n'+c.url
    src.append(' ↗')
    const u=new URL(c.url)
    const episode=(target||c.transcript) && u.hostname==='www.bilibili.com' && u.searchParams.get('p')
    foot.append(marked(site+(episode?' · 第 '+episode+' 集':''),marks,'domain'))
  }
  foot.append(src)
  node.append(foot)
  const bar=el('div','actions')
  const siblings=opts.groups.get(c.sourceId)
  if(!nested && siblings.length>1){
    const side=el('div','siblings')
    side.hidden=true
    const toggle=button('同源 '+siblings.length+' 条 ▾',()=>{
      side.hidden=!side.hidden
      if(!side.childElementCount){
        let i=0
        function appendPage(){
          const last=Math.min(siblings.length,i+12)
          for(;i<last;i++) if(siblings[i]!==row)side.append(card(siblings[i],[],opts,true))
          if(i<siblings.length)side.append(button('更多同源片段',e=>{e.currentTarget.remove();appendPage()},'more'))
        }
        appendPage()
      }
      toggle.textContent=side.hidden?'同源 '+siblings.length+' 条 ▾':'收起同源 ▴'
    },'quiet')
    bar.append(toggle)
    node.append(side)
  }
  if(c.text||c.note) bar.append(action(c.text?'复制摘录':'复制备注','copy',()=>copy(c.text||c.note)))
  const cite=button('复制引用',()=>copy(citation(row)),'quiet')
  cite.title=citation(row)
  bar.append(cite)
  if(opts.edit){
    bar.append(action('编辑','edit',()=>opts.edit(row),'quiet edit',true),
      action('删除','delete',()=>opts.remove(c),'quiet danger',true))
  }
  foot.after(bar)
  return node
}
export function show(entries,query,opts){
  const {hits,marks}=search(entries,query)
  const box=$('#results')
  box.replaceChildren()
  let count=0
  function more(){
    const next=Math.min(count+20,hits.length)
    for(;count<next;count++)box.append(card(hits[count],marks,opts))
    if(count<hits.length) box.append(button('显示更多',e=>{e.currentTarget.remove();more()},'more'))
  }
  more()
  if(!hits.length){
    const empty=el('div','empty')
    if(opts.blank){
      empty.append(el('div','art'),el('h3','','留住想再看的一步'),
        el('p','','在网页上选中文字，点拾遗图标，再按回车。\n也可以直接粘贴分享文案，或记下一个视频时间点。'),
        button('＋  粘贴或新建',opts.add,'primary'),button('看看示例',opts.demo,'quiet'))
    }else if(opts.popupEmpty){
      empty.append(el('h3','','还没有收藏'),el('p','','先保存一段文字或当前页，就能在这里搜到。'))
    }else{
      empty.append(el('h3','','没有找到匹配片段'),el('p','','试试解除筛选或缩短关键词，只搜索你保存过的内容。'),
        button('查看最近记录',opts.reset))
    }
    box.append(empty)
  }
  return hits.length
}
export function navigation(reset){
  const q=$('#query'),box=$('#results')
  q.autocomplete='off'
  q.spellcheck=false
  q.maxLength=256
  document.addEventListener('keydown',e=>{
    if(e.isComposing || $('dialog[open]') || !box.checkVisibility()||e.target.closest('#quickGuide'))return
    if(e.key==='Escape'){reset();q.focus();return}
    if(e.key==='/' && e.target!==q){e.preventDefault();q.focus();return}
    if(e.target.tagName==='SELECT'||e.target.tagName==='BUTTON')return
    const cards=[...box.querySelectorAll(':scope > article')]
    const current=box.querySelector('.current')
    let i=cards.indexOf(current)
    if(e.key==='Enter' && (e.target===q || current)){
      e.preventDefault()
      const choice=cards[Math.max(0,i)]
      choice?.querySelector('.openScript,button.source')?.click()
    }
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault()
      current?.classList.remove('current')
      i=Math.max(0,Math.min(cards.length-1,i+(e.key==='ArrowUp'?-1:1)))
      cards[i]?.classList.add('current')
      cards[i]?.scrollIntoView({block:'nearest'})
    }
  })
}
