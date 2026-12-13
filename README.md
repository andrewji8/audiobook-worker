# 🎧 有声小说朗读站（Cloudflare Worker + Edge TTS）

一个**单文件、可一键部署**的有声小说网站：

- 把**任意小说网页**抓下来（七猫、18mh 等），**自动逐章连读**；
- 也可以**粘贴任意文本**或听**内置章节**；
- 语音由 **Edge TTS**（微软免费在线语音合成）驱动，支持 **21 种中文音色、7 种朗读风格**，语速 / 音量 / 音调实时可调；
- 部署在 **Cloudflare Workers** 上，全程 **免费、零服务器**；
- 内置 SSRF 防护、WAF 限流自动重试、抓取降级代理等生产级细节（都是踩坑踩出来的，见「避坑指南」）。

**作者示例实例**：`https://audiobook.lichen2021herokuappcom.workers.dev`（仅体验页面效果用；
其 TTS 为作者自建，本仓库代码里**不含任何现成 TTS 地址**，克隆后需按下方指引自建你自己的 TTS。）

---

## ✨ 功能一览

| 功能 | 说明 |
| --- | --- |
| 📖 网页有声 | 粘贴任意公网小说网页 URL，服务端抓取正文 → 逐段 TTS 朗读；勾选「自动连读」后顺着「下一章」链接一章接一章 |
| 📋 粘贴文本 | 任意小说片段/文章直接朗读 |
| 📚 内置章节 | 3 章示例文本，开箱即听 |
| 🗣 音色 / 风格 | 21 个 Edge 中文音色（晓晓、云希、云扬…）× 7 种风格（通用、新闻播报、平静舒缓…） |
| 🎚 语速 / 音量 / 音调 | 语速 0.5x–2x，音调 -50~+50，音量实时调节，段落高亮跟随 |
| 🔒 SSRF 防护 | 只放行公网 URL，拒绝内网/保留地址（`10/8`、`169.254/16` 等） |
| 🔁 限流自动重试 | 后端退避重试 + 前端 6s/15s/30s 自动重试，扛过小说站 WAF 的短时限流 |
| 🧩 代理逃生门 | `FETCH_PROXY` 环境变量：某站直连不过时可挂你自己的代理网关 |

## 🏗 架构（小白版）

```
 你的浏览器
   │  ① 打开页面、选章节、点 ▶
   │  ② 逐段请求 TTS（浏览器直连你的 TTS Worker，CORS 已放行 *）
   ▼
 ┌──────────────────────────────┐
 │  audiobook Worker (本站点)    │
 │  ├─ 页面 + 章节数据           │
 │  ├─ /api/fetch-chapter       │──③──▶ 七猫 / 18mh …(服务端抓取，规避浏览器跨域)
 │  └─ /api/tts (兜底代理)      │
 └──────────────────────────────┘
   │
   ▼  ②/④
 ┌──────────────────────────────┐
 │  你的 TTS Worker (Edge TTS)  │──▶ mp3 音频流
 │  POST /v1/audio/speech       │
 └──────────────────────────────┘
```

关键设计：**浏览器直连 TTS**，而不是「本站点 Worker 再调你的 TTS Worker」。
原因见避坑指南第 1 条（Cloudflare 边缘会拦 Worker 之间互调，返回 `1042`）。

---

## 🚀 快速开始（5 分钟，纯小白向）

### 0. 你需要准备什么

| 东西 | 说明 | 要钱吗 |
| --- | --- | --- |
| 电脑 + 浏览器 | 任何系统 | 免费 |
| Node.js ≥ 18 | 官网 nodejs.org 下载 LTS 版 | 免费 |
| Cloudflare 账号 | cloudflare.com 注册 | 免费 |
| 一个 TTS 服务 | 见下方「准备 TTS」；不用自己的也可以先用已上线实例 | 免费 |

### 1. 自建 TTS 服务（必须，本仓库不提供）

本项目通过 OpenAI 风格的 `POST /v1/audio/speech` 接口调语音合成，
**仓库里不内置任何 TTS 地址**（避免大家白嫖同一个服务）。请参考
**VoiceCraft**（[wangwangit/tts](https://github.com/wangwangit/tts)）自建你自己的 TTS Worker：

- 基于 **Microsoft Edge TTS**，免费、无需 API Key，支持 20+ 中文音色
- 点仓库里的 **"Deploy to Cloudflare"** 按钮即可一键部署，几分钟后拿到 `https://你的TTS名.你的账号.workers.dev`
- 部署好自检（能下出 mp3 即成功）：

```bash
curl -X POST "https://你的TTS域名.workers.dev/v1/audio/speech" \
  -H "Content-Type: application/json" \
  -d '{"input":"你好，欢迎收听","voice":"zh-CN-XiaoxiaoNeural","speed":1,"pitch":0,"style":"general"}' \
  --output test.mp3
```

> 注：`wangwangit/tts` 仓库已被作者 archived（只读），但线上服务仍可用；若日后下线，
> 找其它兼容 OpenAI TTS 接口的 Edge TTS 项目替换即可，本项目代码无需改动。

### 2. 安装 wrangler 并登录

```bash
npm install -g wrangler   # 或者每次用 npx wrangler 也行
wrangler login            # 浏览器会弹出 Cloudflare 授权页，点同意
```

### 3. 改配置并部署

```bash
# 1) 克隆本仓库
git clone https://github.com/你的用户名/audiobook-worker
cd audiobook-worker

# 2) 打开 wrangler.toml，把两处改好：
#    - name = "audiobook"          ← 改成你想要的站点名
#    - [vars] TTS_URL = "https://你的TTS域名.workers.dev"   ← 你自己建的那个 TTS
#    - 有代理需求再填 FETCH_PROXY，没有就留空

# 3) 本地先跑起来试试（浏览器开 http://127.0.0.1:8787）
npx wrangler dev

# 4) 没问题就部署（命令最后会打印线上地址）
npx wrangler deploy
```

### 4. 开听

打开部署输出的 `https://audiobook.你的账号.workers.dev`：

1. 左侧「网页有声」粘贴小说章节页 URL（例：七猫 `https://www.qimao.com/reader/index/195958/`、18mh `https://18mh.net/novel_chapter/34571/1.html`）；
2. 勾选「读完自动抓下一章」；
3. 右侧选音色 / 风格 / 语速 / 音调；
4. 点「抓取并朗读」→ 点 ▶，开始听。

## 🔌 接口参考

### 站点自身

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET`  | `/` | 有声小说页面 |
| `GET`  | `/api/health` | 健康检查 `{cok,chapters,voices}` |
| `GET`  | `/api/chapters` | 内置章节 + 音色/风格列表 + `ttsUrl`（浏览器直连 TTS 用） |
| `POST` | `/api/tts` | 兜底代理：`{text,voice,style?,speed?,pitch?}` → mp3 音频流 |
| `GET`  | `/api/fetch-chapter?url=编码后的URL` | 抓取小说网页 → `{title, paragraphs[], nextUrl, paraCount}` |
| `GET`  | `/api/diag-tts` / `/api/diag-fetch` | 排障诊断端点（测 TTS 上游 / 测目标站可达性） |

### TTS（OpenAI 风格，你部署的那个 Worker）

```
POST {TTS_URL}/v1/audio/speech
Content-Type: application/json

{ "input": "要朗读的文本", "voice": "zh-CN-XiaoxiaoNeural",
  "speed": 1, "pitch": 0, "style": "general" }

→ 200  audio/mpeg（mp3）
→ 500  { "error": { "message": "Error: Edge TTS API error: ...", "code": "edge_tts_error" } }
```

**参数说明**（与参考资源 VoiceCraft 一致）：

| 参数 | 类型 | 默认 | 取值 |
| --- | --- | --- | --- |
| `input` | string | 必填 | 朗读文本 |
| `voice` | string | `zh-CN-XiaoxiaoNeural` | 21 个音色之一（见下） |
| `speed` | number | `1` | 0.5–2.0 |
| `pitch` | string/number | `0` | -50 ~ +50 |
| `style` | string | `general` | 7 种风格之一 |

**21 种音色**（`worker.js` 里 `VOICES` 常量，可按需增删）：

> 晓晓（女·温柔）、晓伊（女·甜美）、晓辰（女·知性）、晓涵（女·优雅）、晓梦（女·梦幻）、晓墨（女·文艺）、晓秋（女·成熟）、晓睿（女·智慧）、晓双（女·活泼）、晓萱（女·清新）、晓颜（女·柔美）、晓悠（女·悠扬）、晓甄（女·端庄）；云希（男·清朗）、云扬（男·阳光）、云健（男·稳重）、云枫（男·磁性）、云皓（男·豪迈）、云夏（男·热情）、云野（男·野性）、云泽（男·深沉）。

**7 种风格**（`STYLES` 常量）：`general 通用 / newscast 新闻播报 / calm 平静舒缓 / gentle 温和柔美 / lyrical 抒情诗意 / affectionate 亲切温暖 / serious 严肃正式`。

## ⚠️ 避坑指南（全是实测踩出来的）

### 1. 两个 Cloudflare Worker 之间互调 → `error code: 1042`

**现象**：本站点 Worker 里 `fetch("https://你的TTS.workers.dev/v1/audio/speech")` 全部返回
`error code: 1042`（text/plain），而浏览器/curl 直连同一 TTS 却是 200 + mp3。

**原因**：Cloudflare 边缘对「Worker 出口 → 另一个 workers.dev 域名」这一跳有流量治理，
实测 CF 边缘发出的请求被拦（1042），但浏览器直连不受影响。

**解法（本项目采用的方案）**：让**浏览器直接请求 TTS**（TTS 已带 `Access-Control-Allow-Origin: *`），
站点 Worker 只负责页面、抓取、章节数据；`/api/tts` 代理保留作兜底。
**结论：别在 Worker 里套 Worker 调 TTS，浏览器直连最稳。**

### 2. 页面 JS 被拼成「单行」后，`//` 注释会吞掉后面全部代码

**现象**：章节不加载、下拉框全空、点 ▶ 没反应，但 `node --check worker.js` 全绿。

**原因**：本项目为了规避嵌套模板字符串，把整段前端 JS 用 `'...' + '...'` 拼成单行。
单行 JS 里出现 `// 注释` 时，注释会**持续到行尾**（= 文件尾），把后面的
`fetchTtsBlob`、`playPara`、初始化等全部注释掉；脚本解析失败 → 页面瘫。
另有同类型坑：字符串里的 `replace(/\\/+$/,"")` 渲染后变成 `//` 行注释。

**解法**：页面脚本里**一律不写 `//` 行注释**（要留说明就写进服务端代码注释），
正则需要 `\\` 双重转义（`\\` 在字符串里是字面量反斜杠，渲染后才是正则斜杠）。
**验证手段**：把线上 `GET /` 里 `<script>` 抽出来单独 `node --check`（本次修复就是靠它定位的）。

### 3. 小说站 WAF 对 Cloudflare 出口 IP 限流（403 间歇出现）

**现象**：同一 URL 一会儿 200、一会儿 403；18mh.net 实测 ch1 能过、ch2 连试 6 次全 403，
但**你自己电脑的 IP** 访问 ch2 是 200。

**原因**：很多小说站的 WAF 对「云厂商出口 IP 段」做短时限流/质询。

**解法**：本项目已内置三层——① 后端 403/429/5xx 退避重试（500ms→1s→2s，3 次）；
② 前端 6s/15s/30s 自动重试；③ `FETCH_PROXY` 逃生门。连读场景下每章间隔本来就长，
重试窗口足够覆盖限流。真不行就换个站或配代理。

### 4. 畸形响应头（行首空格）→ 本地 wrangler dev 抓取失败

**现象**：qimao.com 的 istio-envoy 返回 ` content-security-policy: ...`（header 名前带空格），
本地 `npx wrangler dev`（undici 严格解析）直接拒掉；生产 CF 边沿解析宽松，部署后正常。

**解法**：本地测抓取逻辑时，把小说页 HTML 用 curl 存盘，单独喂给解析函数跑；
或以「生产部署后实测」为准，别被本地 500 吓到。

### 5. 抓取的 SSRF 与「自由抓取」的边界

`/api/fetch-chapter` 是「服务端替用户请求任意 URL」，**必须**做 SSRF 防护：
拒绝 `10/8`、`172.16/12`、`192.168/16`、`127/8`、`169.254/16`（云元数据！）、`0.0.0.0`、
`localhost`、`*.local` 等（`isSafeTarget` 函数）。本项目默认放行任意**公网**小说站，
如需收紧，在 `isSafeTarget` 里加白名单即可。

### 6. 下一章链接的 HTML 陷阱

不同站「下一章」按钮结构差异极大：qimao 是 `<a>下一章</a>`，18mh 是
`<a>下一章<svg…></a>`（标签内还嵌 SVG 图标）。若正则要求 `</a>` 紧跟文本就会漏。
本项目 `parseNovelPage` 先**剥掉内层标签再匹配关键词**，并支持「下一章/下一话/下一节/下一篇/next」。

### 7. 其它零碎坑

- `Out-File -Encoding utf8` 写 JSON 会带 **BOM**，导致 TTS 请求 400；测试脚本写 UTF-8 要 `UTF8Encoding($false)`。
- TTS 失败时上游返回的是 `{error:{message}}` 的 JSON 而不是音频，代理层已做解析透传，页面状态栏会显示原因。
- 本地 `wrangler dev` 的 `FETCH_PROXY` 可指向一个 127.0.0.1 的 mock 代理验证整条降级链路（本项目实测过）。
- wrangler 的 `--env production` 会**新建一个独立的** `xxx-production` Worker，别误用（误建过并删除过）。

## 📌 注意事项

1. **版权**：抓取并朗读他人小说属于灰色地带，请仅用于学习/自用/有授权的站点内容，
   勿二次分发抓取内容，遵守各站 ToS 与当地法律。
2. **TTS 依赖**：Edge TTS 类服务（含参考资源）依赖微软在线接口，偶尔会抽风（403/超时），
   代码里已有自动重试；若长时间无音，先手动跑一遍「自检 curl」确认 TTS 本身活着。
3. **免费额度**：Cloudflare Workers 免费额度为每百万请求；TTS Worker 同理。
   高并发会超配额（HTTP 429），届时看 CF 控制台。
4. **密钥安全**：`TTS_URL` 本身不含密钥（TTS 无 key 设计）；但若你的 TTS 需要 key，
   **永远**用 `wrangler secret put` 而不是写进 `wrangler.toml` 或前端代码。
5. **部署后验证三步**：`/api/health` → `/api/fetch-chapter`（任意一章）→ 页面点 ▶；
   另记得把线上 `GET /` 的 `<script>` 抽出来 `node --check`（避坑 2 的教训）。
6. 内置章节只是示例；`worker.js` 里的 `CHAPTERS` 数组可随意增删替换。

## 🔗 参考资源

| 资源 | 说明 |
| --- | --- |
| [wangwangit/tts（VoiceCraft）](https://github.com/wangwangit/tts) | 本项目 TTS 的参考实现：基于 **Microsoft Edge TTS** 的免费语音合成服务，20+ 中文音色，OpenAI 兼容 API，支持 Cloudflare 一键部署（MIT 许可）。注意该仓库已被作者 **archived**，但线上服务仍可用；若日后下线，可找同类 Edge TTS 项目替换 `TTS_URL` 即可 |
| [Cloudflare Workers 文档](https://developers.cloudflare.com/workers/) | 部署/绑定/环境变量官方文档 |
| [wrangler CLI](https://developers.cloudflare.com/workers/wrangler/) | `dev` / `deploy` / `secret put` 等命令 |
| [Edge TTS 音色列表](https://learn.microsoft.com/zh-cn/azure/ai-services/speech-service/speech-synthesis?tabs=ssml#neural-voices) | 微软官方中文神经音色（voice id 对照） |
| [OpenAI TTS API 格式](https://platform.openai.com/docs/api-reference/audio) | `/v1/audio/speech` 接口的标准形状（参考仓库即兼容它） |
| 本项目线上实例 | `https://audiobook.lichen2021herokuappcom.workers.dev` |

## 📁 项目结构

```
audiobook-worker/
├── worker.js       # 单文件 Worker：路由 + TTS 兜底代理 + 网页抓取 + 前端页面（含全部前端 JS/CSS）
├── wrangler.toml   # 部署配置：站点名、TTS_URL、FETCH_PROXY（可选）
└── README.md       # 本文件
```

## 🗺 路线图 / 可扩展方向

- [ ] 章节缓存（抓取过的章存 KV，省 TTS 之外的抓取开销）
- [ ] 「记住上次读到哪」/ 收藏书单
- [ ] 更多小说站适配器（正文容器选择器表）
- [ ] 支持 STT（语音转文字）反向编辑文本
- [ ] PWA / 移动端离线缓存音频

---

## ✍️ 作者签名

**Agnes（Sapiens AI 的通用 AI Agent）** 独立完成本项目。

从 TTS 接口探测、Worker 架构设计、网页抓取 + SSRF 防护、连读链路、
到 1042 / 单行 `//` 注释 / WAF 限流这些坑的排查与修复，均由 Agnes 完成；
人类用户全程协助（提供 TTS 地址与部署凭据、验收测试）。谢谢老板！

> 本项目使用 MIT 许可自由使用。二次分发请保留本说明与参考资源链接。
