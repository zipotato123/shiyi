import {item} from './core.mjs'
export const samples=()=>[
 ['Blender 硬表面建模｜倒角修改器使用指南','docs.blender.org/manual/zh-hans/latest/modeling/modifiers/generate/bevel.html','三维设计/Blender','建模,Blender','浏览器书签 / 教程','避免倒角处出现阴影，检查法线方向。'],
 ['Figma 设计系统与组件库搭建','www.figma.com/community/','设计灵感/界面设计','UI 设计,Figma','浏览器书签 / 设计'],
 ['Ollama · 在本地运行大语言模型','github.com/ollama/ollama','AI 工具,开发技术','本地模型,开源','GitHub / Stars'],
 ['Blender 几何节点入门与实例','www.bilibili.com/video/BV1demo00001/','三维设计/Blender','几何节点','哔哩哔哩 / 教程'],
 ['日系街拍的构图与光影思路','www.xiaohongshu.com/explore/demo1','摄影与后期','构图,摄影','小红书 / 灵感'],
 ['React 官方文档 · 描述用户界面','zh-hans.react.dev/learn/describing-the-ui','开发技术/前端','React,前端','浏览器书签 / 开发'],
 ['Poly Haven · 免费 HDRI、材质与模型','polyhaven.com/','三维设计/材质与纹理','素材,纹理','浏览器书签 / 素材'],
 ['极简主义海报的网格与留白','www.xiaohongshu.com/explore/demo2','设计灵感/字体与排版','排版','小红书 / 灵感'],
 ['ComfyUI 节点工作流与图像生成','github.com/Comfy-Org/ComfyUI','AI 工具','图像生成','GitHub / Stars'],
 ['用光与调色的基础练习','www.douyin.com/video/demo','摄影与后期','调色','抖音 / 默认收藏'],
 ['理解 CSS 网格布局','developer.mozilla.org/zh-CN/docs/Web/CSS/CSS_grid_layout','开发技术/前端','CSS','浏览器书签 / 开发'],
 ['Cycles 渲染中的光照与降噪','docs.blender.org/manual/zh-hans/latest/render/cycles/','三维设计/Blender','渲染','浏览器书签 / 教程'],
 ['设计师配色工具箱','coolors.co/','设计灵感','配色','浏览器书签 / 设计'],
 ['提示词工程指南','www.promptingguide.ai/zh','AI 工具','提示词','浏览器书签 / 学习'],
 ['修复模型黑色阴影与翻转法线','docs.blender.org/manual/zh-hans/latest/modeling/meshes/editing/mesh/normals.html','三维设计/Blender','建模,法线','浏览器书签 / 教程','选择网格后按 Shift + N 重新计算外侧法线。']
].map(([title,url,path,tags,origin,quote],i)=>item({title,url:'https://'+url,dirs:path.split(','),tags:tags.split(','),origin,quote,star:[0,3,6,9].includes(i),created:Date.now()-(i+1)**2*3400000}))
