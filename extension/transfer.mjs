import {validate,backup,maxBytes,markdown,merge} from './backup.mjs'
import {read,transaction} from './storage.mjs'
import {check,equal} from './model.mjs'
import {el,button,notify} from './ui.mjs'

export async function transfer(panel,done){
  const original=await read()
  if(!panel.closest('dialog').open || panel.childElementCount)return
  panel.innerHTML=`
    <p>资料只在当前浏览器配置中。卸载扩展、换设备或损坏磁盘都可能丢失资料，请先备份。</p>
    <h4>导出资料</h4>
    <p>文件包含摘录、备注和完整链接参数。请检查后再分享。</p>
    <div class="exports"></div><div class="preview"></div>
    <hr><h4>从 JSON 恢复</h4>
    <p>选择不超过 32 MiB 的拾遗备份。先检查差异，确认后合并。</p>
    <input id="import" aria-label="导入备份" type="file" accept=".json,application/json">
    <div id="review"></div><hr><div class="drafts"></div>`
  const get=s=>panel.querySelector(s)
  let previousUrl
  const render=(format)=>{
    if(previousUrl)URL.revokeObjectURL(previousUrl)
    const json=format==='json',body=json?backup(original):markdown(original)
    const file=new Blob([body],{type:json?'application/json':'text/markdown;charset=utf-8'})
    const area=el('textarea')
    area.readOnly=true
    area.value=body
    area.ariaLabel='导出预览'
    const a=el('a','primary','下载 '+format.toUpperCase())
    a.download='shiyi-'+new Date().toISOString().slice(0,10)+'.'+format
    a.href=previousUrl=URL.createObjectURL(file)
    const revoke=()=>URL.revokeObjectURL(a.href)
    panel.closest('dialog').addEventListener('close',revoke,{once:true})
    get('.preview').replaceChildren(area,a)
    if(json && file.size>maxBytes) get('.preview').prepend(el('p','error','文件超过 32 MiB，当前版本无法直接导入。请保留原库。'))
  }
  get('.exports').append(button('预览 JSON 备份',()=>render('json')),button('预览 Markdown',()=>render('md')))
  const drafts=Object.keys(localStorage).filter(k=>k.startsWith('draft:'))
  if(drafts.length) get('.drafts').append(button('清除本机弹窗草稿（'+drafts.length+'）',()=>{
    if(confirm('清除所有弹窗草稿？已保存的片段会保留。')){
      for(const key of drafts) localStorage.removeItem(key)
      get('.drafts').textContent='草稿已清除'
    }
  }))
  const review=get('#review')
  let seq=0
  get('#import').onchange=async e=>{
    const file=e.target.files[0], ticket=++seq
    review.replaceChildren()
    if(!file)return
    try{
      check(file.size<=maxBytes,'文件超过 32 MiB')
      const incoming=validate(JSON.parse(await file.text()))
      if(ticket!==seq)return
      const stats=el('p')
      const mode=el('select')
      mode.ariaLabel='冲突处理'
      mode.append(new Option('保留本地','local'),new Option('冲突另存副本','copy'))
      mode.onchange=()=>{
        const r=merge(structuredClone(original),incoming,mode.value)
        stats.textContent='共 '+incoming.clips.length+' 条片段。按来源、项目和片段合计，新增 '+r.added+'，重复 '+r.repeated+'，冲突 '+r.conflicts+'，将跳过 '+r.skipped+' 条记录。'
      }
      mode.onchange()
      const apply=button('确认合并',async()=>{
        apply.disabled=true
        try{
          const {data}=await transaction(db=>{
            check(equal(db,original),'资料已变动，请重新打开备份面板并预览')
            merge(db,incoming,mode.value)
          })
          done(data)
          notify('导入完成 · 共 '+data.clips.length+' 条片段')
        }catch(err){review.replaceChildren(el('p','error',err.message))}
      },'primary')
      review.append(stats,mode,apply)
    }catch(err){
      if(ticket===seq) review.replaceChildren(el('p','error','未导入 · '+(err instanceof SyntaxError?'JSON 文件损坏':err.message)))
    }
  }
}
