import test from 'node:test'
import assert from 'node:assert/strict'
import {item,tree,merge,bookmarks,portable,parseData,indexRow,classify} from '../catalog/core.mjs'
import {pack,unpack} from '../catalog/transfer.mjs'
import {neighbors,lookup,documentFor,termsFor} from '../catalog/find.mjs'
import {samples} from '../catalog/demo.mjs'
const record=(n=1,fields={})=>item({url:'https://example.org/'+n,title:'Blender 建模 '+n,...fields})
test('problem search, bilingual aliases and field ranking',()=>{
 const search=(r,s)=>lookup(documentFor(r,r.dirs),termsFor(s),s)
 const rows=samples()
 assert.ok(search(rows.at(-1),'Blender 模型表面有黑影'))
 assert.ok(search(rows[3],'B站 geometry nodes'))
 assert.ok(!search(rows[0],'不存在的词'))
 assert.ok(search(rows.at(-1),'法线').score>search(rows[0],'法线').score)
 assert.equal(search(rows[0],'法线').clue.label,'摘录')
})
test('frequent tags and shared topics, manual assignments win',()=>{
 const list=Array.from({length:20},(_,i)=>record(i,{tags:i<5?['布料']:[]}))
 assert.equal(tree(list).get('三维设计/布料').size,5)
 const paths=new Map(list.map(r=>[r,['三维设计']]))
 const related=neighbors(list[0],list,paths)
 assert.equal(related.length,3)
 assert.ok(related.every(x=>x.why.includes('布料')))
 assert.deepEqual(neighbors(list[0],[list[1]],new Map())[0].r,list[1])
})
test('threshold, mixed topics, manual override',()=>{
 const items=Array.from({length:20},(_,i)=>record(i))
 assert.equal(tree(items.slice(1)).size,1)
 assert.equal(tree(items).get('三维设计/Blender').size,20)
 const dirs=tree([record(0,{dirs:['我的/资料','收藏']})])
 assert.deepEqual([...dirs.keys()],['我的','我的/资料','收藏'])
})
test('title takes priority over noisy origin and notes for 20 topic families',()=>{
 const cases=['几何节点做树叶','平面设计与海报','Python 从入门到精通','Claude Code 入门','剪映转场','建筑效果图','杭州旅行攻略','全价位平板选购指南','游戏通关攻略','电影解说','吉他指弹','英语口语','Excel 表格','浏览器插件推荐','家庭烘焙','减脂运动','面试技巧','中国历史','汽车试驾','木工手作']
 const expected=['三维设计','设计灵感','开发技术','AI 工具','摄影与后期','建筑设计','生活与旅行','数码与硬件','游戏与电竞','影视与动漫','音乐与声音','学习与考试','办公与效率','实用工具','美食与烹饪','运动与健康','职场与商业','人文与科普','汽车与出行','兴趣与手作']
 for(const [i,title] of cases.entries()){
   const r=record(i,{title,origin:'默认收藏夹',note:'假设备注是摄影'})
   assert.equal(classify(r).dirs[0],expected[i],title)
 }
 assert.deepEqual(classify(record(1,{title:'这个我收藏了',origin:'浏览器书签 / 园区资料'})).dirs,['园区资料'])
 assert.deepEqual(classify(record(1,{title:'这个我收藏了',origin:'哔哩哔哩 / 默认收藏夹'})).dirs,[])
})
test('reject active URLs, preserve multi-part Bilibili IDs',()=>{
 for(const url of ['javascript:alert(1)','data:abc','https://user@abc.cn'])assert.throws(()=>item({url}))
 const url='https://www.bilibili.com/video/BV16Mtt6UEzG/'
 assert.equal(item({url:url+'?p=2&vd_source=x'}).url,url+'?p=2')
})
test('backup restores notes but sharing excludes private text',()=>{
 const r=record(1,{note:'private',quote:'quote',snapshot:'page',dirs:['A','B']})
 assert.deepEqual(parseData(portable([r])),[r])
 const share=parseData(portable([r],true,'A'))[0]
 assert.equal(share.note+share.snapshot+share.quote,'')
 assert.deepEqual(share.dirs,['A'])
 assert.throws(()=>parseData('{"version":22}'))
})
test('safe merge preserves removed and changed records by default',()=>{
 const r=record(1,{trash:true})
 const data=merge([r],[record(1),record(2),record(2)])
 assert.equal(data.skipped,2)
 assert.ok(data.rows[0].trash)
 assert.equal(merge([r],[record(1)],true).changed,1)
})
test('browser bookmarks retain hierarchy and local index covers notes',()=>{
 const data=bookmarks([{title:'A',children:[{url:'https://example.org',title:'title'},{url:'chrome://newtab/'}]}])
 assert.equal(data.length,1)
 assert.equal(data[0].origin,'浏览器书签 / A')
 assert.ok(indexRow(record(1,{note:'法线'})).includes('法线'))
})
test('gzip v1 and v0.3 links only',async()=>{
 const r=record()
 const stream=new Blob([portable([r])]).stream().pipeThrough(new CompressionStream('gzip'))
 assert.deepEqual(await unpack(await new Response(stream).blob()),[r])
 assert.equal(parseData(JSON.stringify({version:3,clips:[r]}))[0].title,r.title)
})
