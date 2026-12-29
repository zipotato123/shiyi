import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,save,index,search,parseTime,stamp,address,extract,remove,jump,citation} from '../extension/model.mjs'
import {merge,validate,backup,markdown} from '../extension/backup.mjs'
const base='https://www.bilibili.com/video/BV1Ji4y1g7Kf/'
const form=(args={})=>({url:base,title:'教程',text:'',note:'',seconds:null,names:[],...args})
const put=(db,args,old)=>save(db,form(args),old).clip
const raw=db=>JSON.parse(backup(db))
const hits=(db,q)=>search(index(db).entries,q).hits.map(r=>r.c)

test('时间 0、分秒、时分秒、上限与非法输入',()=>{
  assert.equal(parseTime(''),null)
  for(const n of [0,1,60,134,148,3600,36000,35999999])assert.equal(parseTime(stamp(n)),n)
  for(const s of ['-1','2:60','1:99:04','1.3','36000000'])assert.throws(()=>parseTime(s))
})
test('同源多片段、分集和普通站点原样保留',()=>{
  const db=empty()
  for(const seconds of [0,134,148])put(db,{url:base+'?t='+seconds,seconds})
  const second=put(db,{url:base+'?p=2&t=50#top',seconds:134})
  assert.equal(db.sources.length,2)
  assert.equal(index(db).groups.get(db.clips[0].sourceId).length,3)
  assert.equal(jump(second),base+'?p=2&t=134#top')
  assert.equal(jump(db.clips[0]),base+'?t=0')
  assert.equal(hits(db,'00:00').length,1)
  assert.equal(jump({...second,url:'https://example.org'}),null)
  for(const suffix of ['?p=2','?p=3','#1','#2','?page=1','?page=2'])put(db,{url:'https://example.org/'+suffix})
  assert.equal(db.sources.length,8)
})
test('重复追加用途、同秒不同笔记、先存链接再存摘录',()=>{
  const db=empty()
  put(db,{})
  put(db,{text:'原文'})
  put(db,{text:'原文',note:'A',seconds:0})
  put(db,{text:'原文',note:'B',seconds:0})
  const r=save(db,form({text:'原文',names:['A','B']}))
  assert.ok(r.duplicate && r.added)
  assert.equal(r.clip.projectIds.length,2)
  assert.equal(db.clips.length,4)
  assert.equal(db.sources.length,1)
  assert.equal(hits(db,'隐藏步骤').length,0)
})
test('跨字段交集、全半角、单字与双字分散命中',()=>{
  const db=empty(), names=['期末海报']
  const a=put(db,{text:'导出ＰｎＧ时保留透明度',names})
  const b=put(db,{text:'印前出血',names})
  assert.deepEqual(hits(db,'海报　透明'),[a])
  assert.deepEqual(hits(db,'海报 出血'),[b])
  assert.deepEqual(hits(db,'png'),[a])
  assert.deepEqual(hits(db,'印'),[b])
  assert.deepEqual(hits(db,'海报 棋盘格'),[])
  const c=put(db,{note:'立体字：字体',text:'体字和字形'})
  assert.deepEqual(hits(db,'立体字形'),[c])
})
test('备注、原文、标题和域名权重',()=>{
  const db=empty()
  const list=['note','text','title'].map(k=>put(db,{[k]:'magic',url:'https://example.com/'+k}))
  list.push(put(db,{url:'https://magic.org'}))
  assert.deepEqual(hits(db,'MAGIC'),list)
})
test('分享文案多链接、短链与纯文字',()=>{
  assert.deepEqual(extract('分享 https://b23.tv/xx，另一个 https://example.org/?p=2。'),['https://b23.tv/xx','https://example.org/?p=2'])
  assert.deepEqual(extract('纯文字'),[])
  for(const url of ['javascript:alert(1)','file:///x','data:text/html,x','https://u:p@example.org','http://a\nb'])assert.throws(()=>address(url))
  const db=empty()
  put(db,{url:'',text:'纯文字',seconds:0})
  const row=index(db).entries[0]
  assert.match(citation(row),/00:00/)
  assert.doesNotMatch(markdown(db),/打开原文/)
})
test('编辑和删除检查过期状态，移动链接清理孤立来源',()=>{
  const db=empty()
  const c=put(db,{})
  const next=put(db,{url:'https://example.net'},c)
  assert.equal(db.sources.length,1)
  assert.throws(()=>put(db,{},c))
  assert.throws(()=>remove(db,c))
  remove(db,next)
  assert.deepEqual(db,empty())
})
test('JSON 无损恢复与幂等导入',()=>{
  const db=empty()
  put(db,{text:'<script>alert(1)</script>',names:['海报'],seconds:0})
  const restored=empty()
  const incoming=validate(raw(db))
  assert.equal(merge(restored,incoming,'local').added,3)
  assert.equal(merge(restored,incoming,'copy').repeated,3)
  assert.deepEqual(restored,db)
  assert.ok(!markdown(db).includes('<script>'))
})
test('冲突副本重映射并可重复导入',()=>{
  const db=empty()
  put(db,{text:'远端',names:['作业']})
  const incoming=validate(raw(db))
  db.projects[0].name='本机'
  db.clips[0].text='本机'
  db.sources[0].title='另一篇'
  const old=structuredClone(db)
  assert.equal(merge(db,incoming,'local').skipped,3)
  assert.deepEqual(db,old)
  assert.equal(merge(db,incoming,'copy').conflicts,3)
  assert.equal(db.clips[1].sourceId,db.sources[1].id)
  assert.deepEqual(db.clips[1].projectIds,[db.projects[1].id])
  assert.equal(merge(db,incoming,'copy').repeated,3)
  assert.equal(db.clips.length,2)
  validate(raw(db))
})
test('非法类型、未知版本、伪造地址、重复 ID、孤立引用拒绝',()=>{
  const db=empty()
  put(db,{names:['设计']})
  for(const change of [
    r=>r.version=3,r=>r.projects=null,r=>r.clips[0].seconds=false,r=>r.clips[0].seconds=-1,
    r=>r.sources[0].site='other',r=>r.sources[0].url='javascript:alert(1)',r=>r.clips[0].url='data:text/plain,1',
    r=>r.clips[0].projectIds=['x'],r=>r.clips[0].sourceId='missing',r=>r.clips[0].note={},
    r=>r.clips.push(r.clips[0]),r=>r.sources[0].title='x'.repeat(1025)
  ]){
    const data=raw(db)
    change(data)
    assert.throws(()=>validate(data))
  }
})
