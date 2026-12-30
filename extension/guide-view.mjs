import {el,button} from './ui.mjs'
import {clock,fold} from './transcript.mjs'
import {buildGuide,guideMarkdown} from './guide.mjs'
import {columns,csv,rowText} from './compare.mjs'
import {address} from './model.mjs'

function download(title,content,suffix){
  const a=el('a')
  a.download=(title||'视频攻略').slice(0,90).replace(/[\\/:*?"<>|]/g,'_')+'-攻略.'+suffix
  a.href=URL.createObjectURL(new Blob([content],{type:suffix==='csv'?'text/csv;charset=utf-8':'text/markdown;charset=utf-8'}))
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function guideView(panel,{move,film,url,copy,status,changed}){
  const get=s=>panel.querySelector(s)
  const bar=get('#guideBar'),box=get('#guideBody'),kind=get('#guideMode')
  let script,g
  const time=item=>button(clock(item.start),()=>move(item),'stamp')
  function table(){
    const tools=el('div','tools compareTools')
    const filter=el('input')
    filter.placeholder='筛选型号、芯片或参数'
    filter.ariaLabel='筛选对比表'
    const order=el('select')
    order.ariaLabel='对比表排序'
    order.append(new Option('按出现时间','time'),new Option('到手价从低到高','low'),new Option('到手价从高到低','high'))
    const count=el('small')
    const viewport=el('div','sheet')
    viewport.tabIndex=0
    const t=el('table'),head=t.createTHead().insertRow(),body=t.createTBody()
    const cols=columns(g.rows)
    const editable=script.method==='screen'
    const set=(i,k,v)=>{
      g.rows[i][k]=v
      script.cues[i].text=rowText(g.rows[i])
      changed()
    }
    for(const k of ['时间',...cols])head.append(el('th','',/价/.test(k)?k+' (元)':k))
    const price=r=>parseFloat(r.到手价)
    function draw(){
      const q=fold(filter.value.trim())
      const matches=g.rows.map((r,i)=>({r,i})).filter(({r})=>fold(rowText(r)).includes(q))
      if(order.value!=='time')matches.sort(({r:a},{r:b})=>{
        const x=price(a),y=price(b)
        if(!Number.isFinite(x)||!Number.isFinite(y))return Number.isFinite(y)-Number.isFinite(x)
        return order.value==='low'?x-y:y-x
      })
      body.replaceChildren()
      count.textContent=matches.length+' / '+g.rows.length+' 项'
      for(const {r,i} of matches.slice(0,400)){
        const tr=body.insertRow()
        tr.insertCell().append(time(r))
        for(const k of cols){
          const cell=tr.insertCell()
          cell.textContent=r[k]||'—'
          if(!editable)continue
          const edit=()=>{
            if(cell.querySelector('input'))return
            const input=el('input')
            input.maxLength=120
            input.value=r[k]||''
            input.ariaLabel=k
            input.onkeydown=e=>{
              if(e.isComposing)return
              if(e.key==='Enter')input.blur()
              if(e.key==='Escape'){e.preventDefault();input.value=r[k]||'';input.blur()}
            }
            input.onblur=()=>{
              const value=input.value.trim()
              if(value||k!=='型号')set(i,k,value)
              cell.textContent=r[k]||'—'
            }
            cell.replaceChildren(input)
            input.focus()
            input.select()
          }
          cell.tabIndex=0
          cell.title='点击校对'+k
          cell.onclick=edit
          cell.onkeydown=e=>{if(e.key==='Enter'&&e.target===cell)edit()}
        }
      }
      if(!matches.length||matches.length>400){
        const cell=body.insertRow().insertCell()
        cell.colSpan=cols.length+1
        cell.textContent=matches.length?'仅显示前 400 项，可筛选或导出全部':'没有匹配项'
      }
    }
    order.onchange=filter.oninput=draw
    tools.append(filter,order,count)
    viewport.append(t)
    draw()
    box.append(tools,viewport,el('small','guideHint','价格取自视频，空项或冲突项显示为 —。'+(editable?'点单元格校对，点时间核对原画面。':'切到文字稿可校对。')+'导出包含全部行。'))
  }
  function outline(){
    const wrap=el('div','outline')
    function list(name,items){
      if(!items?.length)return
      wrap.append(el('h4','',name))
      for(const item of items.slice(0,30)){
        const p=el('div','detail')
        p.append(time(item),el('span','',item.label||item.text))
        wrap.append(p)
      }
      if(items.length>30)wrap.append(el('small','','其余条目见 Markdown 导出'))
    }
    list('准备工作',g.tools)
    list('参数与快捷键',g.params)
    wrap.append(el('h4','',g.mode==='steps'?'操作步骤':'章节要点'))
    let offset=0
    const more=()=>{
      const end=Math.min(offset+60,g.sections.length)
      for(;offset<end;offset++){
        const l=g.sections[offset]
        const sec=el('section','guideSection')
        const title=el('div','stepTitle')
        title.append(el('span','seq',String(offset+1).padStart(2,'0')),el('strong','',l.title),time(l))
        sec.append(title)
        for(const d of l.details){
          const p=el('div','detail')
          p.append(time(d),el('span','',d.text))
          sec.append(p)
        }
        wrap.append(sec)
      }
      if(offset<g.sections.length)wrap.append(button('继续显示',e=>{e.currentTarget.remove();more()}))
      else list('注意事项',g.notes)
    }
    more()
    box.append(wrap)
  }
  function render(){
    g=buildGuide(script,film.value,kind.value)
    box.replaceChildren()
    get('#csv').hidden=g.mode!=='table'
    const empty=g.mode==='table'?!g.rows.length:!g.sections.length
    get('#csv').disabled=get('#copyGuide').disabled=get('#md').disabled=empty
    if(empty){
      box.append(el('p','guideHint',g.mode==='table'?'未找到可配对的型号和指标。可改用画面助手扫描参数卡，或查看章节要点。':'可用文字不足，试试其他视图或校对原文。'))
    }else if(g.mode==='table')table()
    else outline()
  }
  function display(guide){
    for(const id of ['.scriptTop','#lines'])get(id).hidden=guide
    box.hidden=!guide
    get('#showGuide').ariaPressed=String(guide)
    get('#showText').ariaPressed=String(!guide)
    get('#guideActions').hidden=!guide
    get('#tips').textContent=guide?'本机提取 · 请核对数字与分句':'点时间定位 · 可逐句校对或调时'
    if(guide)render()
  }
  kind.onchange=render
  get('#showGuide').onclick=()=>display(true)
  get('#showText').onclick=()=>display(false)
  for(const id of ['csv','md','copyGuide'])get('#'+id).onclick=()=>{
    try{
      const link=url.value.trim()
      address(link)
      const text=id==='csv'?csv(g.rows,link):guideMarkdown(g,film.value,link)
      if(id==='copyGuide')return copy(text)
      download(film.value,text,id)
    }catch(e){status(e.message,true)}
  }
  return (value,choice)=>{
    script=value
    bar.hidden=false
    get('#showText').textContent=value.method==='screen'?'原始条目':'文字稿'
    kind.hidden=value.method==='screen'
    kind.value=choice||'auto'
    display(!!choice)
  }
}
