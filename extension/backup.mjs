import {validateScript,exportScript} from './transcript.mjs'
import {address,check,empty,equal,index,limits,stamp} from './model.mjs'

export const maxBytes=32*1024*1024
export const backup=db=>JSON.stringify({version:db.clips.some(c=>c.transcript?.method==='screen')?3:db.clips.some(c=>c.transcript)?2:1,exportedAt:new Date().toISOString(),...db},null,2)
const validId=id=>typeof id==='string' && /^[\w-]{1,128}$/.test(id)
const date=n=>Number.isSafeInteger(n)&&n>=0&&n<8640000000000000
const str=(x,n)=>typeof x==='string' && x.length<=n
const keys={
  projects:'id name used',
  sources:'id title url key site created updated',
  clips:'id sourceId title url text note seconds projectIds created updated'
}
function fields(obj,spec){
  const names=spec.split(' ')
  check(obj && typeof obj==='object' && !Array.isArray(obj) && names.length===Object.keys(obj).length &&
    names.every(n=>Object.hasOwn(obj,n)),'备份字段不完整或不受支持')
  return Object.fromEntries(names.map(n=>[n,obj[n]]))
}
export function validate(raw){
  check([1,2,3].includes(raw?.version),'备份版本不受支持')
  fields(raw,'version exportedAt projects sources clips')
  check(str(raw.exportedAt,40) && Number.isFinite(Date.parse(raw.exportedAt)),'导出日期错误')
  const db=empty(), maps={}
  for(const [key,spec] of Object.entries(keys)){
    const map=maps[key]=new Map()
    check(Array.isArray(raw[key]),'备份列表格式错误')
    for(const item of raw[key]){
      const hasScript=raw.version>=2 && key==='clips' && Object.hasOwn(item??{},'transcript')
      const v=fields(item,hasScript?spec+' transcript':spec)
      if(hasScript){
        v.transcript=structuredClone(validateScript(v.transcript))
        check(v.transcript.method!=='screen'||raw.version===3,'画面识别结果需要 v3 备份')
        check(v.seconds===null && v.text==='','文字稿字段冲突')
      }
      check(validId(v.id) && !map.has(v.id),'记录 ID 无效或重复')
      if(key==='projects'){
        check(str(v.name,limits.project) && v.name.trim()===v.name && v.name && date(v.used),'项目格式错误')
      }else{
        check(str(v.url,limits.url) && str(v.title,limits.title) && v.title.trim() && date(v.created) && date(v.updated),'来源或日期格式错误')
        const a=address(v.url)
        if(key==='sources') check(v.site===a.site && v.key===a.key,'站点或来源标识与链接不符')
        else{
          check(str(v.text,limits.text) && str(v.note,limits.note) && (v.url||v.text.trim()||v.note.trim()||hasScript),'片段内容错误')
          check(v.seconds===null || Number.isInteger(v.seconds)&&v.seconds>=0&&v.seconds<36000000,'时间无效')
          check(maps.sources.get(v.sourceId)?.key===a.key,'片段缺少来源或链接不一致')
          check(Array.isArray(v.projectIds) && v.projectIds.every(id=>maps.projects.has(id)) &&
            new Set(v.projectIds).size===v.projectIds.length,'项目引用无效')
        }
      }
      map.set(v.id,v)
      db[key].push(v)
    }
  }
  return db
}

// Resolve parents first. Previously made copies are matched by payload, not by array order.
export function merge(db,incoming,mode){
  const counts={added:0,repeated:0,conflicts:0,skipped:0}
  const refs={sources:new Map(),projects:new Map()}
  const localSources=new Map(db.sources.map(s=>[s.id,s]))
  for(const key of Object.keys(keys)){
    const map=new Map(db[key].map(r=>[r.id,r]))
    const reserved=new Set(incoming[key].map(r=>r.id))
    for(const item of incoming[key]){
      let row={...item}
      if(key==='clips'){
        row.sourceId=refs.sources.get(item.sourceId)
        row.projectIds=item.projectIds.map(id=>refs.projects.get(id))
        if(localSources.get(row.sourceId)?.key!==address(row.url).key){
          counts.conflicts++
          counts.skipped++
          continue
        }
      }
      const same=other=>other && equal(other.transcript,row.transcript) && keys[key].split(' ').every(k=>k==='id'||equal(other[k],row[k]))
      const existing=map.get(row.id)
      if(existing && !same(existing)){
        let n=1
        do{row.id=item.id.slice(0,108)+'_copy'+n++}while(reserved.has(row.id)||(map.has(row.id)&&!same(map.get(row.id))))
        if(!map.has(row.id)){
          counts.conflicts++
          if(mode==='local'){
            refs[key]?.set(item.id,item.id)
            counts.skipped++
            continue
          }
        }
      }
      if(map.has(row.id)) counts.repeated++
      else{
        if(!existing) counts.added++
        db[key].push(row)
        map.set(row.id,row)
        if(key==='sources') localSources.set(row.id,row)
      }
      refs[key]?.set(item.id,row.id)
    }
  }
  return counts
}
function escapeMD(s){
  return s.replace(/[\\\x60*_{}[\]()#+.!|<>~&-]/g,'\\$&').replace(/\r?\n/g,'  \n')
}
export function markdown(db){
  return '# 拾遗 · 资料库\n\n'+index(db).entries.map(({c,projects})=>
    ['## '+escapeMD(c.title),projects.length?'项目 · '+escapeMD(projects.join('、')):'',
      c.seconds===null?'':'时间 · '+stamp(c.seconds),
      c.transcript?escapeMD(exportScript(c.transcript)):'',
      c.text?'> '+escapeMD(c.text).replace(/\n/g,'\n> '):'',
      c.note?'备注 · '+escapeMD(c.note):'',
      c.url?'[打开原文](<'+new URL(c.url).href+'>)':''].filter(Boolean).join('\n\n')
  ).join('\n\n---\n\n')+'\n'
}
