import {empty, equal, check} from './model.mjs'
const tables=Object.keys(empty())
const changes=new BroadcastChannel('shiyi:updates')
export const observe=fn=>changes.onmessage=fn
let connection
function open(){
  return connection??=new Promise((resolve,reject)=>{
    const request=indexedDB.open('shiyi',1)
    request.onupgradeneeded=event=>{
      if(event.oldVersion<1) for(const table of tables) request.result.createObjectStore(table,{keyPath:'id'})
    }
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>{
      const db=request.result
      db.onversionchange=()=>{db.close(); connection=null}
      resolve(db)
    }
  })
}

// Read and compare inside one serializable transaction. Only changed rows are written.
export async function transaction(change){
  const db=await open()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(tables,change?'readwrite':'readonly')
    const data={}, undo=[]
    let left=tables.length, result, failure
    tx.onabort=()=>reject(failure||tx.error||Error('写入失败'))
    tx.oncomplete=()=>{
      if(undo.length) changes.postMessage('changed')
      resolve({data,result,undo})
    }
    for(const table of tables){
      const read=tx.objectStore(table).getAll()
      read.onsuccess=()=>{
        data[table]=read.result
        if(--left || !change) return
        try{
          const before=structuredClone(data)
          result=change(data)
          for(const key of tables){
            const store=tx.objectStore(key)
            const previous=new Map(before[key].map(r=>[r.id,r]))
            for(const row of data[key]){
              const old=previous.get(row.id)
              previous.delete(row.id)
              if(!equal(old,row)){
                store.put(row)
                undo.push({key,id:row.id,old,row})
              }
            }
            for(const [id,old] of previous){
              store.delete(id)
              undo.push({key,id,old})
            }
          }
        }catch(e){failure=e;tx.abort()}
      }
    }
  })
}
export const read=async()=> (await transaction()).data
export function revert(steps){
  return transaction(data=>{
    for(const {key,id,old,row} of steps){
      const list=data[key], i=list.findIndex(r=>r.id===id)
      check(equal(list[i],row),'相关记录已更改，无法撤销')
      if(i>=0) list.splice(i,1)
      if(old) list.push(old)
    }
    const s=new Set(data.sources.map(r=>r.id)), p=new Set(data.projects.map(r=>r.id))
    check(data.clips.every(c=>s.has(c.sourceId) && c.projectIds.every(id=>p.has(id))),
      '已有其他片段使用相关记录，无法撤销')
  })
}
