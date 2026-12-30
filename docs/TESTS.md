# v0.3.0 验收记录

在 Windows x64 的独立浏览器配置中测试。自动化测试使用 Python、Playwright 和 Node，用户安装扩展时无需这些开发依赖。

- 26 组 Node 测试通过。覆盖步骤与章节选择、口播报价、双产品同屏、多列价格定位、摄像头像素和充电功率区分、Wh 与 mAh、冲突价格留空、CSV 公式保护及备份版本检查。
- 在线实测一条 17 分 14 秒、没有可读标准字幕的平板选购视频。Chrome 158 的临时测试副本预授 www.bilibili.com，在资料库提交链接，自动判定为测评，输入连接码，实际运行解压后的画面助手。扫描后得到 35 行，成功导出 CSV 和 v3 JSON。行数包含同系列的不同版本，未测全片召回率。多列小字和芯片后缀有误识别，密集汇总页会漏项。最后补充的 Wh 和尺寸解析通过离线用例及已采样 OCR 复查。正式发布包仍使用可选权限，未人工点击首次授权弹窗。
- 解压正式扩展，在 Chromium 160 中通过离线攻略、导出 Markdown、编辑表格、搜索、字幕轨、播放定位、录音控制、备份恢复和 v0.2.1 原地升级测试。Chrome 158 和 Edge 143 离线基础测试通过。

## 当前版本复测

在独立构建目录提供可写的缓存路径。画面助手的构建需要联网获取嵌入式 Python 和 pip。首次启动再下载模型相关依赖。语音助手可沿用已有版本。

```text
node --test tests/model.test.mjs tests/transcript.test.mjs tests/guide.test.mjs
python scripts/package_vision.py build-cache
python scripts/package.py
python -m zipfile -e dist/shiyi-v0.3.0.zip build-cache/release
python tests/guide.py build-cache/release
python tests/video.py build-cache/release
python tests/player.py build-cache/release
python tests/upgrade.py dist/shiyi-v0.2.1.zip dist/shiyi-v0.3.0.zip
python tests/browser.py build-cache/release --brands
```

在线验收需用有权处理的测评视频。检查站点授权、暂停和恢复位置、价格列对应、点击时间、保存与 CSV 回读。测试配置与素材不随源码发布。

# v0.2.1 验收记录

Windows 11 x64，使用独立浏览器配置。测试机已有一个本地助手运行，AI 测试在副本中把回环端口改为 18754 或 18755，未停止原助手。发布包仍使用 17643。

- Node 20 组通过，新增 B 站链接过滤、配对失败不播放、长静音与原始时间偏移测试。
- Chrome 158 实测一个 02:24 的公开 B 站视频。粘贴链接后检测到 0 条标准字幕，选择本机转写。未登录时播放器曾在 01:01 自动暂停，手动恢复后播完，助手返回 67 句。保存后用中间一句的文字搜回，点击目标 82.02 秒，原标签已自动切集，拾遗另开原视频并读到 82.76 秒。未逐字校验准确率。实际音频时长约 143 秒，播放停顿和录制可能造成偏差。在线测试的页面事件还记录到一次来源不明的 undefined，未阻断操作。
- 无头 Chrome 无法人工点击首次站点授权，链接测试使用仅在测试副本预授 www.bilibili.com 的配置。正式 ZIP 仅声明可选权限，首次弹窗需人工确认。另用正式 ZIP 在本地受控页测试工具栏 activeTab 临时授权、取消、只取前段、播放结束自动停止，模拟助手收到前段 51,840 字节和完整 192,000 字节 PCM。
- 本地大文件使用 577,019,457 字节 MP4/AAC。测试样本由自编语音在 0 秒与 124 秒处各播放一次，加入 550 MiB 合法 free 填充块。禁止对输入 File 整体调用 arrayBuffer。覆盖文件大小、长静音与跨段时间偏移，不代表高码率长片的性能。
- Chromium 160、Chrome 158、Edge 143 上用真实助手转写该样本分别约 3.71、3.50、3.45 秒。末句起点 136.654 秒，点击后各自落在 136.96 秒以内，离线重搜通过。曾在长静音中生成重复句，增加静音切分后复测消失。仍会误识别近音词，静音分段不能排除所有错误，未实测两小时。
- 正式扩展解压后通过原生双字幕轨、调时、搜索、下载、收藏编辑、撤销与异常回滚，Chrome 和 Edge 离线冒烟测试通过。原目录从 v0.2.0 升级到 v0.2.1、v1/v2 JSON 合并及恢复测试通过。

## 复测

沿用下方开发环境及打包步骤，升级测试改用 `python tests/upgrade.py dist/shiyi-v0.2.0.zip dist/shiyi-v0.2.1.zip`。运行 `python tests/player.py extension` 使用受控本地页面和模拟助手响应检查录音控制。大文件测试可运行 `python tests/video.py extension 助手目录 大文件.mp4 --brands --two-parts`，样本两段都需有中文语音，含「视频」一词。

扩展内的 demux.mjs 已随包提供，无需在线安装。若要重建，在独立开发目录安装 `mediabunny@1.66.8` 和 `esbuild@0.28.2`。将下面一行经 stdin 传给 esbuild，参数为 `--bundle --format=esm --platform=browser --minify`。输出放入 extension/demux.mjs，保留文件首行的来源与许可声明，把 mediabunny 包内 LICENSE 复制到 extension/MPL.txt。

```js
export {ALL_FORMATS,Input,BlobSource,AudioBufferSink} from "mediabunny"
```

# v0.2.0 验收记录

2026-12-29 在 Windows 11 x64、i7-12800HX、约 16 GiB 内存上测试。Node 24.14.0、Python 3.14.3、Playwright。使用独立无头测试配置，不安装进个人浏览器。

## 已验证

| 场景 | 结果 |
| --- | --- |
| 扩展 ZIP | 48,653 字节，约 47.5 KiB。解压目录通过浏览器测试。基础路径未观察到扩展主动外部请求。 |
| 可选助手 ZIP | 72,821,243 字节，约 69.4 MiB。解压到带中文的目录，用随包 Python 启动，错误连接码得到 403。正式请求只到 127.0.0.1。 |
| Node 单元测试 | 17 组通过，含 v1 规则、SRT/VTT/BCC、跨句搜索、毫秒与录音偏移、损坏数据、文字稿冲突、跳转链接。 |
| 原生字幕 | Chromium 160.0.8195.19 在受控的双轨测试页优先选中中文，读取 3 句后恢复轨道状态。修改字幕和时间后，原页定位至 7.2 秒附近。验证摘录、全文高亮、筛选、TXT/SRT 下载、非法字幕回退与断网重搜。 |
| 公开页面 | 开发阶段在 [Able Player 示例](https://ableplayer.github.io/ableplayer/demos/video1.html) 实际读到 15 句，保存后点第二句，目标 9.165 秒，随后播放器读到 9.69 秒。未保留该站字幕。 |
| 本地文件 | 打包后以 17 秒无字幕 WebM/Opus 测试中文转写。Chromium 160.0.8195.19、Chrome 158.0.8127.108、Edge 143.0.3650.96 分别约 1.52、1.58、1.40 秒出稿。各自得到 3 到 4 句，保存与断网搜索通过。点击最后一句后，三次播放位置均在目标 0.4 秒以内。 |
| 标签页录音 | 隔离的 Chromium 通过自动选择测试标签页共享音频。浏览器静音导致几乎无声时提示检查音量。正常播放后获得约 0.21 MiB 录音，助手返回 4 句。没有使用个人浏览器标签或麦克风。 |
| 升级与迁移 | 解压 v0.1.0 生成普通收藏，原路径升级至 v0.2.0，旧片段字段相同。断网分别验证 v1 与 v2 合并、重复导入和全新配置恢复。干净配置恢复后逐项比对来源、项目、片段完全一致。冲突选「保留本地」会保留已存在的项目使用时间。 |
| 旧功能回归 | 网页选区保存、重启后断网找回、受限页、多视频选择、草稿、编辑撤销、恶意文本、异常回滚、过期预览、B 站普通播放与第二集时间跳转通过。 |
| 常规片段性能 | 与历史记录相同的 5000 条固定样本，冷启动 249.3 ms，100 次检索中位 8.4 ms，P95 12.6 ms，最大 43.3 ms。该样本不代表 5000 份长视频文字稿。 |

## 限制与失败样例

- 测试语音为 Windows 中文系统语音朗读自编教程。实际识别曾把「拾遗」写成「时疑」或「时意」，也曾把「导出」听成「岛出」。已提供逐句校对和调时。未对长课、方言、多人对话或其他语言做准确率评估，短样本耗时不能推算长视频。
- 未登录的两条 B 站样例没有标准可读字幕轨。Plyr 示例可列出字幕轨但未取得字幕内容。B 站跳转通过与网页字幕提取是两项独立测试。YouTube 只验证了链接构造。未测试 DRM、嵌入式跨域播放器或所有视频格式。
- 未实测两小时或 512 MiB 极限，解码和推理占用本机内存，建议长视频先拆分或导出音轨。页面弹窗授权与播放行为还会受浏览器版本和系统策略影响。

## 复现与打包

在源码目录用开发环境执行。单独使用扩展与 Windows 助手无需安装开发依赖。

```sh
node --test tests/model.test.mjs tests/transcript.test.mjs
python -m pip install playwright
python -m playwright install chromium
python scripts/assistant.py build-cache
python scripts/package.py
python tests/browser.py extension --bench --brands --live --bili
python tests/video.py extension
python tests/upgrade.py dist/shiyi-v0.1.0.zip dist/shiyi-v0.2.0.zip
```

`assistant.py` 可选，首次运行从 Python 官网、GitHub、Hugging Face 下载并比对 SHA-256，已存在正确缓存时可离线重建。再运行 `package.py` 打包源码和扩展，生成本版本校验清单。源码包不带模型、上游二进制或历史 ZIP。升级测试需要另备 v0.1.0 安装包。

要复测真实引擎，请分别解压安装包和 AI 包，并准备一段含「视频」且足够分成多句的中文视频。运行 `python tests/video.py 解压的扩展目录 解压的助手目录 测试视频.webm --brands`。该测试在本机启动临时助手并在结束时关闭。未安装两个品牌浏览器时移除 --brands。公开站点与标签页共享的补充测试不包含在离线单测内。

---

# v0.1.0 历史验收记录

测试日期为 2026-12-29。Windows 11 x64（26200），i7-12800HX，约 16 GiB RAM，Node 24.14.0，Python 3.14.3。采用独立无头配置与 Playwright，测试使用的浏览器配置、下载和截图均不进入发布包。

## 如何复现

从源码目录运行下列命令。用户安装扩展无需这些开发工具。

```sh
node --test tests/model.test.mjs
python scripts/package.py
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py extension --bench
```

浏览器测试要求带有 CDP Extensions.triggerAction 的新版完整 Chromium。可将 `extension` 替换为安装 ZIP 解压后的目录。追加 `--brands` 在已安装的 Chrome 和 Edge 做基础验证，`--live` 访问真实网页，`--bili` 访问真实 B 站。在线测试依赖站点、地区和网络情况。测试使用临时用户配置，不复用日常浏览器。可通过环境变量 SHIYI_RUN 指定临时目录的父目录。打包输出为 dist 下的安装包、源码包和 SHA256SUMS.txt。

## 功能与边界

| 测试 | 实际结果 |
| --- | --- |
| Node 核心测试 | 10 组通过。时间解析、同源和分集、重复与跨项目、中文和全半角、排序、分享链接、过期编辑、JSON 无损往返、副本映射与异常输入。 |
| Chrome 158.0.8127.108 / Edge 143.0.3650.96 | 两款都用 CDP 加载未打包目录，完成新建、保存、断网重载和搜索。完整交互回归在下述 Chromium 上执行。 |
| Chromium 160.0.8195.19 | 通过浏览器扩展操作打开真实弹窗。在 [Example Domain](https://example.com/) 选中正文，回车保存，关闭弹窗和重启同配置后均能离线搜回，键盘打开原网址。 |
| B 站真实播放器 | 未登录访问[普通播放地址](https://www.bilibili.com/video/BV1xx411c7mD/?t=26)和[多集教程第二集](https://www.bilibili.com/video/BV1Ji4y1g7Kf/?p=2&t=134)。弹窗读到 00:26 和 02:14，保存后从资料库点击时间，仍为 p=2，播放器时间接近 134 秒。一次验证不能保证其他播放器、地区或登录状态。 |
| 失败回退 | chrome://version/ 显示手动粘贴，2400 字备注关弹窗后恢复并可清除。合成页面用两路 canvas.captureStream 测试视频选择、00:00、弹窗搜索与保存撤销，表单选区未被带入。 |
| 资料库 | 空库和只读示例、跨字段高亮、分享文案多个链接、项目多选与移除撤销、同源展开、编辑、站点和类型筛选、复制引用成功反馈、删除撤销均通过。长标题在 640 CSS 像素宽度无整页横向溢出。 |
| 迁移与输入 | 实际下载 JSON 与 Markdown，另一空配置断网恢复 3 个片段、2 个来源、2 个项目，再导入新增 0。保留本机和另存副本均通过。带 HTML 的文字未生成脚本或图片节点。 |
| 失败回滚 | 无效 JSON、未知版本、缺来源、超过 32 MiB、主动抛错中止事务均未改动原库。另一窗口写入后，过期预览被拒绝。 |
| 网络 | 测试监听资料库请求和弹窗资源时序，未发现扩展主动向外取用资源。访问测试站点、点击原链接和站点自身加载的资源单列。未做操作系统级抓包。 |

## 性能口径

固定生成 5000 条、每条正好 300 个汉字及标点的摘录。建库后关闭浏览器并用原测试配置重开。冷启动自资料库页面导航开始，至从 IndexedDB 载入、建索引并生成首屏结果的 ready 标记。热测用 10 种输入循环 10 轮，每轮从设置搜索框并派发 input 到连续两次 requestAnimationFrame，包含首批至多 20 张卡片的 DOM 更新。按升序第 95 个值报告 P95。无头测量不含物理屏幕显示延迟。

## 发布包复测

重新解压 `shiyi-v0.1.0.zip` 后，以该目录执行 `python tests/browser.py <解压目录> --bench --brands --live --bili`，全部通过。未在日常浏览器配置中安装。扩展包包含自编示例，开发依赖和测试材料不在包内。

| 项目 | 最终实测 | 方案目标 |
| --- | ---: | ---: |
| 安装 ZIP | 34,411 字节（33.6 KiB） | ≤ 1 MiB |
| 冷启动至可搜索 | 236.3 ms | ≤ 1000 ms |
| 热搜索中位 / P95 / 最大 | 8.3 / 12.4 / 40.6 ms | P95 ≤ 150 ms |
| 默认路径观察到的扩展主动外部请求 | 0 | 0 |

测试中曾遇到默认自动化配置停用扩展、页面脚本修改的模拟播放器属性无法跨隔离环境读取，以及测试等待表达式被扩展 CSP 拦截。分别改用启用扩展的独立配置、真实本地视频流及 Playwright 定位器断言，保留了扩展原有的隔离与安全策略。

## 尚未验证

未做七天连续使用、真实参与者对照、操作系统级快捷键冲突或所有站点兼容性测试。窄视口用于模拟常见放大布局，未逐一验证所有系统缩放与辅助设备组合。

建议先连用七天，记录至少三次真实回找和失败原因。之后可邀请 6–10 位自愿参与者，隔天轮换普通收藏夹与拾遗，分别完成海报透明导出和采访降噪两题。每轮限时 90 秒，能指出原出处和两个正确步骤才算成功。报告成功、超时与放弃人数，至少四人两轮都成功时再比较保存与找回总耗时的配对中位降幅。当前没有真人效率提升结论。
