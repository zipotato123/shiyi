import test from 'node:test'
import assert from 'node:assert/strict'
import {validateScript,clock,parseCaptions,exportScript,matching} from '../extension/transcript.mjs'
import {empty,save,index,search,jump} from '../extension/model.mjs'
import {merge,validate,backup,markdown} from '../extension/backup.mjs'
import {biliLink} from '../extension/bili.mjs'
import {transcribe,audibleSpans} from '../extension/media.mjs'
test('静音不送识别，长停顿两侧保留上下文和原始偏移',()=>{
  const samples=new Float32Array(160000)
  assert.deepEqual([...audibleSpans(samples)],[])
  samples[16000]=1
  samples[32000]=-.4
  samples[144000]=.1
  assert.deepEqual([...audibleSpans(samples)],[[8000,40001],[136000,152001]])
})
test('B 站完整链接仅保留视频标识和分集',()=>{
  const link='https://www.bilibili.com/video/BV1xx411c7mD/'
  assert.equal(biliLink(link+'?trackid=abc&vd_source=123&p=2&t=59#x'),link+'?p=2')
  assert.equal(biliLink(link+'?spm_id_from=test'),link)
  assert.equal(biliLink('https://www.bilibili.com/video/av123'),'https://www.bilibili.com/video/av123/')
  for(const bad of ['abc',link+'?p=0',link+'other',link.replace('www.','user@www.'),
    link.replace('.com','.com.example.org'),link.replace('https:','http:')])
    assert.equal(biliLink(bad),'')
})
test('未配对不启动网页播放',async()=>{
  let started=false
  const run=code=>transcribe(()=>{started=true},code,'zh',new AbortController().signal,()=>{})
  await assert.rejects(run('bad'),/连接码/)
  const old=globalThis.fetch
  try{
    globalThis.fetch=async()=>new Response(JSON.stringify({error:'未授权'}),{status:403})
    await assert.rejects(run('000000000000'),/未授权/)
    assert.equal(started,false)
  }finally{globalThis.fetch=old}
})
const vtt='WEBVTT\n\nNOTE intro\n\n1\n00:00.000 --> 00:02.300 align:start\n<b>海报</b>导出\n\npart2\n00:02.300 --> 00:05.123\n透明度 &amp; PNG'
const transcript=parseCaptions(vtt,'track',1)
const base={title:'讲义',text:'',note:'',names:['期末'],seconds:null,url:'https://www.bilibili.com/video/BV1xx411c7mD/?p=2'}
const make=()=>{const db=empty();save(db,{...base,transcript});return db}
test('VTT 含标记、注释、毫秒零点和 SRT 回读',()=>{
  assert.equal(transcript.cues[0].start,0)
  assert.equal(transcript.cues[1].text,'透明度 & PNG')
  assert.equal(clock(3700123,true),'01:01:40,123')
  assert.deepEqual(parseCaptions(exportScript(transcript,'srt')).cues,transcript.cues)
  assert.match(exportScript(transcript),/\[00:02\] 透明度/)
})
test('BCC、多行字幕、Whisper 偏移量',()=>{
  assert.equal(parseCaptions('{"body":[{"from":3.2,"to":4.5,"content":"步骤"}]}').cues[0].start,3200)
  const ai=parseCaptions('1\r\r\n00:00:00,000 --> 00:00:02,800\r\r\n第一行\r\n第二行','ai',0,5000)
  assert.deepEqual(ai.cues,[{start:5000,end:7800,text:'第一行\n第二行'}])
})
test('拒绝空、非法时间、损坏、未知来源及过长内容',()=>{
  for(const input of ['','WEBVTT','零','00:69.000 --> 00:70.000\nA','00:02.000 --> 00:01.000\nB','{"body":[{}]}'])
    assert.throws(()=>parseCaptions(input))
  for(const invalid of [{video:-1},{method:'remote'},{cues:[]},{cues:[{start:0,end:2,text:'X'.repeat(10001)}]}])
    assert.throws(()=>validateScript({...transcript,...invalid}))
})
test('跨项目、跨句、全文、时间与高亮定位',()=>{
  const entries=index(make()).entries
  for(const query of ['透明度','期末 png','导出透明','00:02','海报 PNG'])assert.equal(search(entries,query).hits.length,1)
  assert.equal(matching(transcript.cues,['导出透明']).length,2)
  assert.equal(matching(transcript.cues,['png'])[0].start,2300)
  assert.equal(search(entries,'未讲过的内容').hits.length,0)
})
test('同源普通收藏、重复文字稿与不同稿并存',()=>{
  const db=make()
  save(db,base)
  assert.ok(save(db,{...base,transcript}).duplicate)
  save(db,{...base,transcript:parseCaptions(vtt.replace('透明度','底色'))})
  assert.equal(db.clips.length,3)
  assert.equal(db.sources.length,1)
})
test('版本 1 兼容，混合备份往返，内容冲突与损坏回滚',()=>{
  const old=empty()
  save(old,base)
  const v1=JSON.parse(backup(old))
  assert.equal(v1.version,1)
  const db=make()
  merge(db,validate(v1),'local')
  const v2=JSON.parse(backup(db))
  assert.equal(v2.version,2)
  const next=empty()
  merge(next,validate(v2),'copy')
  assert.deepEqual(next,db)
  assert.equal(merge(next,validate(v2),'copy').added,0)
  assert.match(markdown(next),/透明度/)
  v2.clips[0].transcript.cues[0].text='修订'
  assert.equal(merge(next,validate(v2),'copy').conflicts,1)
  assert.equal(next.clips.length,3)
  v2.clips[0].transcript.cues[0].end=-1
  assert.throws(()=>validate(v2))
  v2.version=1
  assert.throws(()=>validate(v2))
})
test('时间跳转保留分集、YouTube 播放列表与普通页回退',()=>{
  assert.equal(jump({...base,seconds:0}),base.url+'&t=0')
  assert.equal(jump({url:'https://www.youtube.com/watch?v=abc&list=123&t=1s',seconds:42}),'https://www.youtube.com/watch?v=abc&list=123&t=42s')
  assert.equal(jump({url:'https://example.org/',seconds:42}),null)
})
