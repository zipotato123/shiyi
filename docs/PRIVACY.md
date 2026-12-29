# 隐私与权限

拾遗 v0.2.1 的扩展包没有后台服务、常驻网页脚本、账号、遥测、远程字体、缩略图服务或模型。扩展页内容安全策略将主动网络连接限制在 http://127.0.0.1:17643。默认不连接，只有主动开始本地或网页转写时才向本机助手发请求。发布目录可直接审查。

## 用户触发的读取

- [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) 在用户点击图标或使用[扩展快捷键](https://developer.chrome.com/docs/extensions/reference/api/commands)时为当前页提供临时访问。即使准备使用弹窗搜索，打开弹窗也会先尝试带入当前页信息。
- [scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting) 用于在当前标签的主框架执行一次 `capture.mjs` 内的读取函数。返回页面标题、地址、普通选区和可见于主文档的 HTML 视频元素时间状态。跳过表单和可编辑区域的选区，不读取表单值、密码、私信列表、历史或其他标签页内容。请勿主动选中不想保存的敏感文字。
- 没有全站[主机权限](https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions)、剪贴板读取权限或下载管理权限。禁用隐私窗口。复制由点击触发，粘贴由用户完成。打开原文或点击跳转后，目标站点会收到正常的导航请求。

## 字幕、媒体与转写助手

- 点击「视频转文字」后，扩展通过当前页临时授权读取主文档的 HTML 视频、字幕轨标签和时间。点「读取字幕」会临时启用所选字幕轨，原站播放器可能为此请求它自己的字幕文件。读取后恢复原轨道状态。详见 [TextTrack.mode](https://developer.mozilla.org/en-US/docs/Web/API/TextTrack/mode)。
- 原网页关联保存在当前资料库的 sessionStorage，包含网址和标签页编号。点击时间只尝试定位同一网址的对应视频。选择本地文件后，当前资料库页可临时持有文件引用，刷新或关闭即失效。
- 点击「连接 B 站」时，浏览器会询问是否授予 `https://www.bilibili.com/*` 站点权限，允许打开并操作对应网页。该权限可能持续生效，可在扩展管理页撤销。链接保留视频标识和分集，打开时会正常访问站点。拾遗不读取 Cookie 或调用私有字幕接口。使用工具栏图标的临时授权方式可跳过此项。
- 「从头播放并转写」通过播放器的 captureStream 和 MediaRecorder 在当前浏览器内采集所选 B 站视频的音轨。开始时会回到零秒并设置原速，取消时会暂停视频。仅在内存中汇集压缩音频，播放完成后分段解码，视频画面不会交给助手。正常播放可能更新 B 站观看历史。
- 「录制标签页音频」需要浏览器的[屏幕共享选择器](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia)。只接受有音频的浏览器标签页，录制器只保存音轨，不请求麦克风。主动点击停止、结束共享、关闭面板或达到两小时上限后结束采集。不要选择含敏感通话或私人通知的标签页。
- 助手仅绑定 IPv4 回环地址。每次启动生成随机连接码，检查扩展来源格式、Host、连接码和音频长度。连接码不进入收藏库。扩展先验证连接，再将用户选择的音轨解码为 16 kHz 单声道 PCM 交给本机助手。白名单语言和固定的命令行参数交给 whisper.cpp。音频经内存传递，助手不主动写入音频文件或调用外部识别服务。关闭页面可能不会立即终止已提交的计算。
- 请只运行可信来源的助手并避免共享连接码。回环 HTTP 不加密，不适合不可信的共用计算机。组件与许可见 [助手说明](../local/使用说明.txt)。

## 数据去向

正式资料放在[扩展自己的 IndexedDB](https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies) 中。弹窗输入时使用扩展本地 localStorage 保存草稿，含网址与当时的编辑内容。保存成功或清除草稿后移除对应草稿。最近打开的至多 200 个片段 ID 和打开时间也保存在本机，用于排序。打开搜索只在内存中建立索引。

JSON、Markdown 和复制的内容可能包含敏感摘录及网址参数，均未加密。请先检查，防止把临时凭据或私人内容分享给别人。下载后的文件由你管理，卸载扩展不会移除这些文件。扩展本机资料可能因卸载、换配置、清理存储或设备损坏而丢失，请定期导出并验证备份。
