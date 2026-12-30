import {clock,fold} from './transcript.mjs'
import {columns,readRow,spokenRows} from './compare.mjs'
import {jump} from './model.mjs'

const action=/点击|单击|双击|打开|关闭|新建|创建|勾选|选择|选择器|输入|导出|导入|保存|复制|粘贴|调整|设置|修改|设为|拖动|添加|删除|切换|进入|安装|下载|运行|执行|按下|放入|加入|倒入|切成|搅拌|加热|烤箱|翻炒|拧紧|插入|连接|启动|上传|取出|放置|前往|到达|领取|装备|解锁|合成|击败|\b(?:click|open|install|add|type|select|press|save|export|create|run|set)\b/i
const step=/^(?:第[一二三四五六七八九十百\d]+步|首先|然后|接着|下一步|最后一步|step\s*\d+)/i
const warning=/注意|切记|不要|千万别|务必|否则|容易出错|避免|必须|不能|别忘|警告|\b(?:avoid|never|warning|do not)\b/i
const intro=/^(大家好|欢迎来到|欢迎收看|哈喽|记得点赞|谢谢观看|感谢观看|感谢收看|下期再见|一键三连|请点赞|点赞关注|hello everyone|thanks for watching)/i
const important=/关键|核心|总结|结论|重点|原因|意味着|也就是说|因此|所以|原理|区别|定义|作用|优点|缺点|建议|适合|本质|因为|在于|关键在于|举例|例如|therefore|because|in summary/i
const boundary=/^(?:第[一二三四五六七八九十百\d]+[章节部分讲课点]|接下来看|再来讲|接下来讲|接下来是|最后总结|总结一下|chapter\s+\d+)/i
const parameter=/(?:\d+(?:\.\d+)?\s*(?:%|毫秒|秒|分钟|小时|度|℃|克|毫升|厘米|毫米|像素|px|fps|dpi|hz|gb|mb|kg|mm|cm)|\d{2,5}\s*[×x*]\s*\d{2,5}|(?:Ctrl|Alt|Shift|Cmd)\s*\+\s*\w+|(?:设为|调到|改为|设置为)\s*[\d.]+)/ig
export const reviewTitle=s=>/选购|横评|测评|评测|购买指南|怎么选|对比|性价比|全价位|推荐榜|buying guide|versus|comparison|review/i.test(s)
const shorten=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s
function sentences(cues){
  const lines=[]
  for(const cue of cues){
    for(const piece of cue.text.replace(/\s+/g,' ').split(/(?<=[。！？!?；;])|(?<=\.)\s+(?=[A-Z])/u)){
      const text=piece.trim().replace(/^(嗯+|呃+|那么|好的)[,， ]+/,'')
      const last=lines.at(-1)
      if(!text||/^[【[(（]?(音乐|掌声|音效|music|applause)[】\])）]?$/i.test(text)||last?.text===text)continue
      if(last&&cue.start-last.end<1600&&last.text.length<54&&!/[。！？!?；;.]$/.test(last.text)&&
        !boundary.test(text)&&!step.test(text)&&!warning.test(text)&&(!action.test(text)||last.text.length<6||/[,，]$/.test(last.text))){
        last.text+=/[A-Za-z0-9]$/.test(last.text)&&/^[A-Za-z0-9]/.test(text)?' '+text:text
        last.end=cue.end
      }else lines.push({...cue,text})
    }
  }
  return lines.filter(x=>x.text.length>1&&!(intro.test(x.text)&&!action.test(x.text)))
}

function chapters(lines){
  const groups=[]
  const count=Math.min(12,Math.max(1,Math.ceil(Math.sqrt(lines.length/2))))
  const width=Math.ceil(lines.length/count)
  let current=[]
  for(const line of lines){
    const gap=line.start-(current.at(-1)?.end??line.start)
    if(current.length&&(boundary.test(line.text)||gap>12000||current.length>=width*1.4||
      (current.length>=width&&important.test(line.text)))){
      groups.push(current)
      current=[]
    }
    current.push(line)
  }
  if(current.length)groups.push(current)
  return groups.map(group=>{
    const sorted=group.map((l,i)=>({...l,i,weight:(important.test(l.text)?4:0)+(boundary.test(l.text)?3:0)+
      (/\d/.test(l.text)?1:0)+Math.min(l.text.length,32)/20+(i===0?1:0)})).sort((a,b)=>b.weight-a.weight)
    const best=sorted.slice(0,Math.min(3,Math.ceil(group.length/3))).sort((a,b)=>a.i-b.i)
    const lead=boundary.test(group[0].text)?group[0]:best[0]
    const title=shorten(lead.text.split(/[。！？；]/)[0],38)
    return {start:group[0].start,title,details:best.filter(x=>x.text.replace(/[。！？；]$/,'')!==title)}
  })
}
export function buildGuide(script,title='',choice='auto'){
  if(script.method==='screen')return {mode:'table',rows:script.cues.map(readRow)}
  const lines=sentences(script.cues)
  const steps=lines.filter(l=>(step.test(l.text)||action.test(l.text))&&!warning.test(l.text))
  const rows=spokenRows(script.cues)
  const tutorial=steps.length>=2&&(steps.length>=lines.length*.22||lines.some(l=>step.test(l.text))||/教程|步骤|攻略|实操|tutorial/i.test(title))
  const mode=choice==='auto'?(rows.length>=2||rows.length&&reviewTitle(title)?'table':tutorial?'steps':'chapters'):choice
  if(mode==='table')return {mode,rows}
  if(mode==='chapters')return {mode,sections:chapters(lines)}
  const notes=lines.filter(l=>warning.test(l.text))
  const tools=lines.filter(l=>/准备|材料|工具|需要用到|首先需要|原料|食材|软件版本|所需|prerequisite/i.test(l.text))
  const values=new Map()
  for(const l of lines)for(const m of l.text.replace(/(?:设为|调到|改为|设置为)\s*(?=\d+(?:\.\d+)?\s*[a-zA-Z%℃度秒克毫分像厘小×])/gi,'').matchAll(parameter)){
    if(!values.has(fold(m[0])))values.set(fold(m[0]),{...l,label:m[0]})
  }
  const indices=new Map(lines.map((line,i)=>[line,i]))
  const sections=steps.map(l=>{
    const next=lines[indices.get(l)+1]
    return {start:l.start,title:l.text.replace(/^第[一二三四五六七八九十\d]+步[,，、：: ]*/,'')||l.text,
      details:next&&next.start-l.end<4000&&!warning.test(next.text)&&!action.test(next.text)&&!step.test(next.text)&&
        (important.test(next.text)||/\d/.test(next.text))?[next]:[]}
  })
  return {mode,tools,notes,params:[...values.values()],sections}
}
const escape=s=>String(s).replace(/[\\\x60*_{}[\]()#+.!|<>~&-]/g,'\\$&').replace(/[\r\n]+/g,' ')
export function guideMarkdown(g,title,url){
  const out=['# '+escape(title||'视频攻略'),'']
  if(url)out.push('[原视频](<'+new URL(url).href+'>)','')
  function time(ms){
    const link=jump({url,seconds:Math.floor(ms/1000)})
    return link?'['+clock(ms)+'](<'+link+'>)':clock(ms)
  }
  if(g.mode==='table'){
    const keys=columns(g.rows)
    out.push('| 时间 | '+keys.join(' | ')+' |','|'+(' --- |'.repeat(keys.length+1)))
    for(const r of g.rows)out.push('| '+time(r.start)+' | '+keys.map(k=>escape(r[k]||'—')).join(' | ')+' |')
  }else{
    const list=(name,items)=>{
      if(items?.length)out.push('## '+name,'',...items.map(l=>'- '+time(l.start)+' '+escape(l.label||l.text)),'')
    }
    list('准备工作',g.tools)
    list('参数与快捷键',g.params)
    out.push(g.mode==='steps'?'## 操作步骤':'## 章节要点','')
    for(const [i,l] of g.sections.entries()){
      out.push((i+1)+'. '+time(l.start)+' '+escape(l.title))
      for(const d of l.details)out.push('   - '+time(d.start)+' '+escape(d.text))
    }
    out.push('')
    list('注意事项',g.notes)
  }
  return out.join('\n')+'\n'
}
