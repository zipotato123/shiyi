import test from 'node:test'
import assert from 'node:assert/strict'
import {item,tree,merge,bookmarks,portable,parseData,indexRow} from '../catalog/core.mjs'
import {pack,unpack} from '../catalog/transfer.mjs'
const record=(n=1,fields={})=>item({url:'https://example.org/'+n,title:'Blender 建模 '+n,...fields})
test('threshold, mixed topics, manual override',()=>{
 const items=Array.from({length:20},(_,i)=>record(i))
 assert.equal(tree(items.slice(1)).size,1)
 assert.equal(tree(items).get('三维设计/Blender').size,20)
 const dirs=tree([record(0,{dirs:['我的/资料','收藏']})])
 assert.deepEqual([...dirs.keys()],['我的','我的/资料','收藏'])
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
