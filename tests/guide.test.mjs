import test from 'node:test'
import assert from 'node:assert/strict'
import {buildGuide,guideMarkdown} from '../extension/guide.mjs'
import {cardRows,consolidate,csv,tableScript,readRow} from '../extension/compare.mjs'
import {scriptFrom} from '../extension/transcript.mjs'
import {empty,save} from '../extension/model.mjs'
import {backup,validate} from '../extension/backup.mjs'

const url='https://www.bilibili.com/video/BV1234567890/'
const script=(...lines)=>scriptFrom(lines.map((text,i)=>({text,start:i*2000,end:i*2000+1800})))
test('tutorial has timed steps, parameters, tools and cautions',()=>{
  const s=script('大家好。','准备工具和原图。','第一步，打开文档。','然后设置为 300 dpi。','注意不要覆盖原件。')
  const g=buildGuide(s)
  assert.equal(g.mode,'steps')
  assert.equal(g.sections.length,2)
  assert.equal(g.tools.length,1)
  assert.equal(g.notes.length,1)
  assert.equal(g.params[0].label,'300 dpi')
  assert.match(guideMarkdown(g,'示例',url),/t=4/)
  assert.equal(buildGuide(s,'','chapters').mode,'chapters')
})
test('lecture uses chapters, no invented steps',()=>{
  const g=buildGuide(script('第一章，水循环。','太阳是能量来源。','第二章，降水。','关键是温度。'))
  assert.equal(g.mode,'chapters')
  assert.equal(g.sections.length,2)
  assert.match(guideMarkdown(g,'课程',''),/降水/)
})
test('spoken rows distinguish a quote and a sale price',()=>{
  const g=buildGuide(script('小米平板 7，发售价 1999 元。','到手价 1799 元。','OPPO Pad 3，价格 2300 元。'))
  assert.equal(g.mode,'table')
  assert.equal(g.rows[0].到手价,'1799')
  assert.equal(g.rows[0].发售价,'1999')
  assert.equal(g.rows[1].报价,'2300')
  assert.equal(g.rows[1].到手价,undefined)
  const tablet=buildGuide(script('iPad Pro，电池 31.29Wh + 20W。'),'平板测评')
  assert.equal(tablet.rows[0].电池,'31.29Wh')
  assert.equal(tablet.rows[0].充电,'20W')
})
const box=(x,y,t,h=30)=>[x,y,106,h,t,.97]
test('two products on one card and camera pixels',()=>{
  const card=(x,name,n)=>[box(x,45,name,60),box(x,145,'发售价'),box(x,200,'￥2099'),box(x+130,200,'¥1399.85'),
    box(x+265,200,'¥'+n),box(x,460,'11英寸 LCD'),box(x,590,'前置800W')]
  const rows=cardRows([...card(35,'小新Pad',1599),...card(525,'小米平板',1699)],3000)
  assert.deepEqual(rows.map(r=>r.到手价),['1599','1699'])
  assert.equal(rows[0].历史低价,'1399.85')
  assert.equal(rows[1].充电,'')
  assert.equal(cardRows([box(40,42,'在售款机型价格变化',66),...card(30,'Pad',2000).slice(1)],0).length,0)
})
test('multiple variants use independent price pairs',()=>{
  const cols=[60,280,500,720].flatMap((x,i)=>[box(x,220,'发售价¥8999'),box(x,280,'¥6699'),box(x+80,275,'¥'+(7000+i))])
  const rows=cardRows([box(660,40,'Pad Pro',58),...cols],14000)
  assert.deepEqual(rows.map(r=>r.到手价),['7000','7001','7002','7003'])
  assert.match(rows[3].型号,/第4列/)
})
test('price ties kept blank, formula escaping, timed source, v3 restore',()=>{
  const r={start:6000,型号:'=BAD',到手价:'1111'}
  assert.equal(consolidate([r,{...r,到手价:'2222'}])[0].到手价,'')
  const data=csv([r],url)
  assert.ok(data.startsWith('\uFEFF'))
  assert.ok(data.includes("'=BAD"))
  assert.match(data,/t=6/)
  const db=empty()
  const transcript=tableScript([r],0)
  save(db,{url,title:'评测',names:[],text:'',seconds:null,note:'',transcript})
  const obj=JSON.parse(backup(db))
  assert.equal(obj.version,3)
  const clip=validate(obj).clips[0]
  assert.deepEqual(readRow(clip.transcript.cues[0]),r)
  assert.throws(()=>validate({...obj,version:2}))
})
