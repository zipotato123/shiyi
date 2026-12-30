import {clock,scriptFrom,fold} from './transcript.mjs'
import {jump} from './model.mjs'

export const fields=['型号','到手价','历史低价','发售价','报价','存储','处理器','尺寸','屏幕','电池','充电','要点']
const tidy=t=>t.normalize('NFKC').replace(/\s+/g,' ').trim()
const money=/[¥￥]\s*\d+(?:,\d{3})*(?:\.\d{1,2})?/g
const norm=t=>fold(t).replace(/[\s·]/g,'')
const chip=/(?:骁龙|晓龙|天玑|麒麟|猎户座|Helio|Snapdragon|Exynos|[AM]\d{1,2}\b|联发科|高通|苹果\s*[AM]\d)/i
const brand=/(?:平板|pad|tab\b|pro\b|air\b|mini\b|华为|荣耀|小新|小米|联想|红米|苹果|三星|拯救者|一加|vivo|oppo|redmi|iqoo|huawei|xiaomi|matebook|thinkpad|galaxy|iphone|笔记本|耳机|相机|手表|手机)/i

function specs(text){
  const get=re=>text.match(re)?.[0]?.replace(/\s+/g,'')||''
  const memory=get(/\b(?:[1-6]|8|12|16|18|24|32|48|64|96)\s*(?:GB?)?\s*\+\s*\d{1,4}\s*(?:GB|TB)/i)
  const size=get(/\b\d{1,2}(?:\.\d+)? *(?:英寸|寸|["″])/).replace(/["″]/,'英寸')
  const screen=[get(/\d{3,4}\s*[xX×*]\s*\d{3,4}/),get(/\d{2,3}\s*Hz/i),get(/(?:AMOLED|OLED|LCD|MiniLED)/i)].filter(Boolean).join(' · ')
  const power=text.match(/(?:(?:mAh|Wh)\s*[+\-]?|快充|充电|功率)\s*(\d{1,3}(?:\.\d+)?)\s*W\b/i)?.[1]
  return {存储:memory,尺寸:size,屏幕:screen,电池:get(/\d{1,2},?\d{3}\s*mAh|\b\d{1,3}(?:\.\d+)?\s*Wh\b/i).replace(',',''),充电:power?power+'W':''}
}
function price(text){
  return (text.match(money)||[]).map(s=>s.replace(/[¥￥,\s]/g,'')).filter(t=>Number(t)>0).join(' / ')
}

// Coordinates are normalized to 0..1000. Partition at the heading boundary
// before assigning prices, so two adjacent products cannot share a price.
export function cardRows(lines,start){
  const items=lines.map(([x,y,w,h,t,score])=>({x,y,w,h,text:tidy(t),score})).filter(l=>l.y<885&&l.score>=.63)
  const heads=items.filter(l=>l.y<240&&l.h>=44&&l.w>=75&&l.text.length<=60&&l.score>.79&&!/[¥￥]|价位|元以下|元以上|价格变|在售款|机型价格|机型最低|汇总/.test(l.text)
    &&(brand.test(l.text)||(/\d/.test(l.text)&&/[a-zA-Z\u4e00-\u9fff]/.test(l.text)))).sort((a,b)=>a.x-b.x)
  if(!heads.length||heads.length>3)return []
  const rows=[]
  for(const [i,head] of heads.entries()){
    const left=i?head.x-12:0,right=heads[i+1]?heads[i+1].x-12:1001
    const area=items.filter(l=>l.x+l.w/2>=left&&l.x+l.w/2<right&&l.y>head.y+head.h*.6)
    const candidates=area.filter(l=>l.y<390&&price(l.text)&&l.score>=.70)
    const amounts=candidates.length>=6?candidates:candidates.filter(l=>l.score>.74)
    if(!amounts.length)continue
    const text=area.map(l=>l.text).join('\n')
    if(amounts.length>=6){
      // One family name over a matrix of variants. Use the left-aligned
      // launch/history pair as each column's anchor, not the OCR line order.
      const anchors=amounts.filter(l=>l.y<258&&amounts.some(b=>b.y>l.y+34&&Math.abs(l.x-b.x)<24)).sort((a,b)=>a.x-b.x)
      if(anchors.length<3||!/到手|参数与价|发售/.test(text))continue
      const pitch=Math.min(...anchors.slice(1).map((a,n)=>a.x-anchors[n].x))
      if(pitch<100||pitch>340||anchors[0].x>pitch*.7||anchors.at(-1).x+pitch<880)continue
      for(const [n,a] of anchors.entries()){
        const number=Math.round((a.x-anchors[0].x)/pitch)+1
        const end=a.x+pitch-42
        const col=area.filter(l=>l.x>=a.x-42&&l.x<end&&l.y<485)
        const low=amounts.find(l=>Math.abs(l.x-a.x)<24&&l.y>a.y+34)
        const sale=amounts.find(l=>l.x>a.x+43&&l.x<end&&Math.abs(l.y-low.y)<38)
        if(!sale)continue
        const block=col.filter(l=>l.y>325).map(l=>l.text).join(' ')
        const spec=specs(block)
        const cpu=col.find(l=>l.y>330&&chip.test(l.text))
        rows.push({start,型号:head.text+' · 第'+number+'列',发售价:price(a.text),历史低价:price(low.text),存储:specs(col.map(l=>l.text).join(' ')).存储,
          到手价:price(sale.text),处理器:cpu?.text.replace(/^麒麟×(?=\d)/,'麒麟X')||'',尺寸:spec.尺寸,屏幕:spec.屏幕,电池:spec.电池,充电:spec.充电})
      }
      continue
    }
    if(amounts.length>3)continue
    const row={start,型号:head.text,...specs(text)}
    const battery=area.find(l=>/mAh/i.test(l.text))
    if(!row.充电&&battery){
      const watts=area.find(l=>Math.abs(l.x-battery.x)<25&&l.y>=battery.y&&l.y-battery.y<65&&/^[+-]?\s*\d{1,3}W$/i.test(l.text))
      if(watts)row.充电=watts.text.replace(/^[+-]\s*/,'')
    }
    if(!row.尺寸){
      const inches=area.find(l=>l.h>=54&&l.y>300&&l.y<490&&/^\d{1,2}(\.\d+)?$/.test(l.text))
      if(inches&&/[英美]寸/.test(text))row.尺寸=inches.text+'英寸'
      const ambiguous=area.find(l=>l.h>=45&&l.y>300&&l.y<490&&/^\d{1,2}\.\d[对°]$/.test(l.text))
      if(!row.尺寸&&ambiguous&&row.屏幕&&/平板|pad|tab\b|拯救者/i.test(head.text))row.尺寸=ambiguous.text.slice(0,-1)+'英寸'
    }
    const cpu=area.find(l=>l.y<525&&chip.test(l.text)&&l.text.length<32&&!price(l.text))
    if(cpu)row.处理器=cpu.text.replace(/^晓龙/,'骁龙').replace(/\*$/,'')
    const prices=amounts.sort((a,b)=>a.x-b.x)
    const aligned=prices.length===3&&Math.max(...prices.map(l=>l.y))-Math.min(...prices.map(l=>l.y))<65
    if(aligned&&/发售|历史|到手|参数与价/.test(text)){
      ;[row.发售价,row.历史低价,row.到手价]=prices.map(l=>price(l.text))
    }else{
      for(const l of prices){
        const label=area.find(t=>t!==l&&Math.abs(t.x-l.x)<60&&t.y<=l.y&&l.y-t.y<65&&/历史|发售|到手/.test(t.text))?.text||l.text
        if(/历史/.test(label))row.历史低价=price(l.text)
        else if(/发售/.test(label))row.发售价=price(l.text)
        else if(/到手/.test(label))row.到手价=price(l.text)
      }
      // Compact cards stack two white prices beside a large current price.
      if(prices.length===3&&/(?:参数与价|到手价|发售)/.test(text)){
        const [a,b,c]=prices
        if(Math.abs(a.x-b.x)<48&&c.x-b.x>48&&Math.abs(a.y-b.y)>25){
          row.发售价=price((a.y<b.y?a:b).text)
          row.历史低价=price((a.y<b.y?b:a).text)
          row.到手价=price(c.text)
        }
      }
    }
    if((row.到手价||row.发售价||row.历史低价)&&(row.屏幕||row.尺寸||row.处理器||row.电池||row.存储))rows.push(row)
  }
  return rows
}

export function consolidate(input){
  const byName=new Map()
  const base=r=>norm(r.型号).replace(/^samsung/i,'三星')
  const singles=new Map(input.filter(r=>!r.型号.endsWith('列')&&r.到手价&&r.发售价)
    .map(r=>[base(r)+'/'+r.到手价+'/'+r.发售价,r]))
  for(const row of input){
    const short=base(row).replace(/第\d+列$/,'')
    const single=singles.get(short+'/'+row.到手价+'/'+row.发售价)
    const id=single?short:base(row)
    if(!byName.has(id))byName.set(id,[])
    byName.get(id).push(row)
  }
  return Array.from(byName.values(),group=>{
    const result={start:group[0].start}
    for(const field of fields){
      const counts=new Map()
      for(const r of group)if(r[field])counts.set(r[field],(counts.get(r[field])||0)+1)
      const ranked=[...counts].sort((a,b)=>b[1]-a[1])
      if(ranked.length)result[field]=ranked[0][0]
      if(/价/.test(field)&&ranked.length>1&&ranked[0][1]===ranked[1][1])result[field]=''
    }
    result.start=(group.find(r=>r.到手价===result.到手价)||group[0]).start
    return result
  }).sort((a,b)=>a.start-b.start)
}

export function rowText(r){
  return fields.filter(k=>r[k]).map(k=>k+'：'+r[k]).join('\n')
}
export function tableScript(rows,video){
  return scriptFrom(rows.map(r=>({start:r.start,end:r.start+1000,text:rowText(r)})),'screen',video)
}
export function readRow(cue){
  const r={start:cue.start}
  for(const line of cue.text.split('\n')){
    const pos=line.indexOf('：'),key=line.slice(0,pos)
    if(pos>0&&fields.includes(key))r[key]=line.slice(pos+1)
  }
  return r
}
export function spokenRows(cues){
  const rows=[]
  let current
  for(const {start,text} of cues){
    const t=tidy(text)
    const name=t.match(/(?:^|第[一二三四五六七八九十\d]+款(?:是)?|接下来(?:是)?|推荐的是|再来看|然后是|型号[是为:]?)\s*([^,。!?：:]{2,42}?)(?=[,。!?：:]|到手价|售价|价格|搭载|配备|采用|$)/)?.[1]
    if(name&&brand.test(name)&&/\d|pad|pro|mini/i.test(name)&&!/(支持|这个|我们|所有|可以|相比|价格|不要|如果)/.test(name)){
      const product=name.replace(/^第[一二三四五六七八九十\d]+款(?:是)?|^接下来(?:是)?|^推荐的是|^再来看|^然后是|^型号[是为:]?/,'').trim()
      if(product&&product!==current?.型号){current={型号:product,start};rows.push(current)}
    }
    if(!current||start-current.start>45000)continue
    for(const m of t.matchAll(/(历史最低价|历史低价|史低|首发价|发售价|到手价|到手|售价|价格|现价)[约为是只需低至 :¥]*(\d+(?:\.\d+)?)/g)){
      current[/历史|史低/.test(m[1])?'历史低价':/首发|发售/.test(m[1])?'发售价':/到手/.test(m[1])?'到手价':'报价']=m[2]
    }
    for(const [k,v] of Object.entries(specs(t)))if(v)current[k]=v
    const cpu=t.match(/(?:搭载|处理器是|采用)([^,。!]{2,24})/)?.[1]
    if(cpu&&chip.test(cpu))current.处理器=cpu
    if(/适合|优势|缺点|不足|不建议|优点|注意/.test(t))current.要点=t
  }
  return consolidate(rows.filter(r=>Object.keys(r).length>2))
}

export function columns(rows){
  return fields.filter(k=>k==='型号'||rows.some(r=>r[k]))
}
export function csv(rows,url){
  const keys=columns(rows)
  const cell=value=>{
    let text=String(value??'')
    if(/^[\s\uFEFF]*[=+@-]/.test(text))text="'"+text
    return '"'+text.replaceAll('"','""')+'"'
  }
  return '\uFEFF'+[['时间',...keys,'来源'],...rows.map(r=>[clock(r.start),...keys.map(k=>r[k]),jump({url,seconds:Math.floor(r.start/1000)})||url])]
    .map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n'
}
