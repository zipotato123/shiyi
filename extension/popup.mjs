import {capture} from './capture.mjs'
import {save} from './model.mjs'
import {read,transaction,revert} from './storage.mjs'
import {editor} from './editor.mjs'
import {$,catalog,button,notify,report,library,show,navigation,go} from './ui.mjs'

$('#library').onclick=library
$('#video').onclick=async()=>{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
  await go(chrome.runtime.getURL('library.html#video='+tab.id))
}
let rows=catalog({sources:[],clips:[],projects:[]})
function switchTab(find){
  $('#video').hidden=find
  $('#lookup').hidden=!find
  $('#editor').hidden=find
  $('#collect').ariaPressed=String(!find)
  $('#find').ariaPressed=String(find)
  if(find){$('#query').focus();render()}
  else $('#collect').blur()
}
function reset(){$('#query').value='';render()}
function render(){show(rows.entries,$('#query').value,{groups:rows.groups,reset,popupEmpty:!rows.entries.length})}
$('#collect').onclick=()=>switchTab(false)
$('#find').onclick=()=>switchTab(true)
$('#query').oninput=render
navigation(reset)
let pending=false
document.addEventListener('keydown',e=>{
  if(e.key==='Enter' && !e.isComposing && !$('#editor').hidden && e.target===document.body){
    if($('#save')) $('#save').click()
    else pending=true
  }
})
async function init(){
  const [page,data]=await Promise.all([capture(),read()])
  rows=catalog(data)
  if(!$('#lookup').hidden) render()
  if(!page) notify('无法读取此页，可手动粘贴文字和链接')
  const submit=editor($('#editor'),data,{
    initial:page||{},manual:!page,draft:'draft:'+(page?.url||'manual'),
    onSave:async form=>{
      const {result,data,undo}=await transaction(d=>save(d,form))
      rows=catalog(data)
      const msg=result.duplicate?(result.added?'已经存过，已追加项目':'已经存过'):'已保存到'+(form.names.join('、')||'未归类')
      const actions=[button('备份',()=>go(chrome.runtime.getURL('library.html#backup')),'quiet')]
      if(!result.duplicate || result.added) actions.unshift(button('撤销',async()=>{
        rows=catalog((await revert(undo)).data)
        notify('已撤销')
        if(!$('#lookup').hidden) render()
      },'quiet'))
      notify(msg,...actions)
    }
  })
  if(pending) submit.click()
}
init().catch(report)
