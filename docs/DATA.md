# 数据格式 v1、v2 与 v3

v0.3 仅在包含画面识别结果时导出 v3。每张表使用一份 `method: "screen"` 的 transcript，每行对应一个带时间的 cue，text 按行记录「字段名：内容」。同一帧可有多行，使用相同起点。画面、助手连接码和临时筛选条件不入库。操作步骤、章节和口播表在打开时从文字稿重新生成。导入支持 v1 到 v3，v3 需用 v0.3 或后续兼容版本恢复。

v0.2 沿用 v1 的对象仓库和已有记录。只含普通片段时继续导出 v1。含文字稿时导出 v2，并在文字稿片段上增加可选字段 `transcript`。旧扩展不能读取 v2 备份。以下是该字段的示例。

```json
{
  "method": "track",
  "video": 0,
  "cues": [
    {"start": 0, "end": 2300, "text": "今天介绍视频剪辑。"},
    {"start": 2300, "end": 5100, "text": "首先打开素材。"}
  ]
}
```

- method 取 track（网页字幕）、file（导入文件）、ai（本机转写）或 screen（画面识别）。video 为主文档视频序号，从 0 起。每句 start 和 end 均为整数毫秒，按开始时间排序，区间长度为正，最大终点为 100 小时。
- 一个文字稿片段保存 1 至 20000 句、合计最多 100 万个 UTF-16 码元，单句最多 10000。片段的 seconds 为 null，text 为空，可仅有标题和文字稿。单独摘录另建普通片段，以整秒定位。
- 单份字幕文件限制 8 MiB。JSON 备份导入仍有 32 MiB 上限。保存文字稿前校验时间和内容，导入合并时比较整份文字稿，冲突可另存。音视频文件、文件路径、临时标签页授权和连接码不进入备份。

## 通用字段

IndexedDB 名为 `shiyi`，当前数据库版本 1。三个对象仓库都以 `id` 为主键。升级入口为 `storage.mjs` 的 `onupgradeneeded`。数据修改在同一个读写事务内读取、比对并写入差异，事务完成才提示成功。跨窗口用 BroadcastChannel 通知刷新。撤销检查受影响对象是否发生后续变化。

JSON 为 UTF-8。最小有效空库如下。

```json
{"version":1,"exportedAt":"2026-12-29T00:00:00.000Z","sources":[],"clips":[],"projects":[]}
```

| 数组 | 每条记录的必填字段 |
| --- | --- |
| sources | id、title、url、key、site、created、updated |
| clips | id、sourceId、title、url、text、note、seconds、projectIds、created、updated |
| projects | id、name、used |

- ID 为 1 至 128 位 ASCII 字母、数字、下划线或短横线。每类记录内唯一。created、updated 和 used 是毫秒时间戳，exportedAt 是 ISO 时间字符串。版本号是整数。
- title 为非空标题，最多 1024 个 UTF-16 码元。片段保存独立标题和采集时原链接。text、note 为不超过 100000 码元的字符串。普通片段的 url、text、note 至少一项有内容。
- url 可为空，或为不含登录凭据的 HTTP(S) 原始网址，最多 8192 码元。site 是 hostname。key 为浏览器 URL 序列化结果，只对 www.bilibili.com/video/ 下常规 BV、av 地址移除数值 t 参数，保留分集、其他参数和锚点。无网址时 site 和 key 均为空。
- seconds 为 null 或 0 到 35999999 的整数。projectIds 为去重后的项目 ID 数组，可为空。name 长度为 1 到 80 码元。sourceId、projectIds 必须指向文件内对象，来源 key 必须与片段网址对应。
- 导入先检查文件大小、版本、字段、类型、主键和引用。预览统计按三个对象集合合计。完全相同的记录跳过。相同 ID 内容不同可保留本地，关联来源指向不同网址时会跳过不兼容片段。选择另存时先处理项目和来源，再重写片段引用，副本 ID 追加编号，重复导入复用相同副本。
- 确认时重新比对预览时的本地快照。资料变化时要求重新预览，任何写入错误会中止事务。草稿、最近打开记录、界面状态和索引不进入导出。Markdown 仅作阅读用途。
