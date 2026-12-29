export async function seed(){
  const {transaction}=await import('./storage.mjs')
  const topics=['海报透明度','印前出血','采访降噪','剪辑字幕','曲线配色','纹理贴图','材质反光','镜头转场','布局网格','环境光照']
  const sentence='整理参考资料时，先把页面上的操作顺序记下来，再用一个独立文件逐项比对输出结果，保留下一轮修改所需的参数。'
  await transaction(db=>{
    if(db.clips.length)throw Error('需要空测试库')
    for(let i=0;i<5000;i++){
      const id='r'+i, title='学习笔记 '+i, url='https://example.org/'+i
      const times={created:1700000000000+i,updated:1700000000000+i}
      db.sources.push({id,title,url,key:url,site:'example.org',...times})
      const text=(topics[i%10]+sentence.repeat(7)).slice(0,300)
      db.clips.push({id,title,url,sourceId:id,text,note:'编号 '+i,seconds:i,projectIds:[],...times})
    }
  })
}
export async function measure(){
  const q=document.querySelector('#query'), samples=[]
  const words=['海报 透明','出血','采访 降噪','字幕','纹理','参数','材质 参考','镜头转场','不存在的关键词','00:00']
  for(let i=0;i<100;i++){
    const t=performance.now()
    q.value=words[i%words.length]
    q.dispatchEvent(new Event('input'))
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    samples.push(performance.now()-t)
  }
  samples.sort((a,b)=>a-b)
  return {n:samples.length,median:samples[49],p95:samples[94],max:samples[99]}
}
