export async function capture(){
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
  if(!tab || tab.incognito) return null
  try{
    const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>{
      if(!/^https?:$/.test(location.protocol)) return null
      const selection=window.getSelection()
      const editing='input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]'
      const blocked=n=>(n?.parentElement?.closest(editing) || n?.closest?.(editing))
      let text=''
      if(selection && !selection.isCollapsed && !blocked(document.activeElement)
        && !blocked(selection.anchorNode) && !blocked(selection.focusNode)){
        const fragment=selection.getRangeAt(0).cloneContents()
        if(!fragment.querySelector(editing)) text=selection.toString().trim()
      }
      const videos=Array.from(document.querySelectorAll('video'),(v,i)=>({
        label:'视频 '+(i+1), seconds:v.readyState>=1 && Number.isFinite(v.currentTime)?Math.floor(v.currentTime):null
      }))
      return {url:location.href,title:document.title,text,videos}
    }})
    return result
  }catch{return null}
}
