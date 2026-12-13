// ============================================================================
// 有声小说 Cloudflare Worker
//  - 前端页面（内置章节 + 粘贴自定义文本）
//  - /api/tts  代理调用你的 TTS Worker（解决浏览器跨域，音频统一走本 Worker）
// ============================================================================

// ---- 配置 ---------------------------------------------------------------
// 你的 TTS Worker 地址（OpenAI 风格：POST /v1/audio/speech，返回 mp3 音频流）。
// 仓库不提供任何现成 TTS 服务——请参考 https://github.com/wangwangit/tts 自建，
// 然后在 wrangler.toml [vars] TTS_URL（或 wrangler secret put TTS_URL）里填你自己的地址。
// 仓库默认值为空：未配置时 /api/tts 会返回明确错误，不会指向任何人的 TTS。
const DEFAULT_TTS_URL = "";
const TTS_ENDPOINT = "/v1/audio/speech";

// 可用语音列表（实测你的 TTS 支持的 Edge TTS 音色，与官方页面一致）。
const VOICES = [
  { id: "zh-CN-XiaoxiaoNeural", name: "晓晓 (女声·温柔)" },
  { id: "zh-CN-YunxiNeural", name: "云希 (男声·清朗)" },
  { id: "zh-CN-YunyangNeural", name: "云扬 (男声·阳光)" },
  { id: "zh-CN-XiaoyiNeural", name: "晓伊 (女声·甜美)" },
  { id: "zh-CN-YunjianNeural", name: "云健 (男声·稳重)" },
  { id: "zh-CN-XiaochenNeural", name: "晓辰 (女声·知性)" },
  { id: "zh-CN-XiaohanNeural", name: "晓涵 (女声·优雅)" },
  { id: "zh-CN-XiaomengNeural", name: "晓梦 (女声·梦幻)" },
  { id: "zh-CN-XiaomoNeural", name: "晓墨 (女声·文艺)" },
  { id: "zh-CN-XiaoqiuNeural", name: "晓秋 (女声·成熟)" },
  { id: "zh-CN-XiaoruiNeural", name: "晓睿 (女声·智慧)" },
  { id: "zh-CN-XiaoshuangNeural", name: "晓双 (女声·活泼)" },
  { id: "zh-CN-XiaoxuanNeural", name: "晓萱 (女声·清新)" },
  { id: "zh-CN-XiaoyanNeural", name: "晓颜 (女声·柔美)" },
  { id: "zh-CN-XiaoyouNeural", name: "晓悠 (女声·悠扬)" },
  { id: "zh-CN-XiaozhenNeural", name: "晓甄 (女声·端庄)" },
  { id: "zh-CN-YunfengNeural", name: "云枫 (男声·磁性)" },
  { id: "zh-CN-YunhaoNeural", name: "云皓 (男声·豪迈)" },
  { id: "zh-CN-YunxiaNeural", name: "云夏 (男声·热情)" },
  { id: "zh-CN-YunyeNeural", name: "云野 (男声·野性)" },
  { id: "zh-CN-YunzeNeural", name: "云泽 (男声·深沉)" },
];
const DEFAULT_VOICE = "zh-CN-XiaoxiaoNeural";

// 风格选项（style 参数）
const STYLES = [
  { id: "general", name: "通用风格" },
  { id: "newscast", name: "新闻播报" },
  { id: "calm", name: "平静舒缓" },
  { id: "gentle", name: "温和柔美" },
  { id: "lyrical", name: "抒情诗意" },
  { id: "affectionate", name: "亲切温暖" },
  { id: "serious", name: "严肃正式" },
];
const DEFAULT_STYLE = "general";

// ---- 内置章节（示例文本，可自行替换/增删） --------------------------------
const CHAPTERS = [
  {
    id: "c1",
    title: "第一章 · 山雨",
    text:
      "夜里的雨，落在青瓦上像细碎的鼓点。\n" +
      "老茶馆的门半掩着，檐下一盏灯笼被风吹得打转。\n" +
      "掌柜收起最后一套茶盏，忽然听见檐角有人咳嗽。\n" +
      "“进来吧，外头雨大。”\n" +
      "那人没应声，只把一把油纸伞靠在门框，水顺着伞骨滴成一串。\n" +
      "他坐下，要了一壶最便宜的热茶。\n" +
      "“这雨，得下到什么时候？”\n" +
      "掌柜擦着茶台，笑而不语。\n" +
      "“下到你心里那件事，想明白为止。”\n" +
      "烛火跳了一下，茶汤里浮起一圈一圈的纹。",
  },
  {
    id: "c2",
    title: "第二章 · 旧信",
    text:
      "抽屉最底层，压着一封没有寄出的信。\n" +
      "纸边已经发黄，字迹是二十年前的那种钢笔，墨色里带着一点蓝。\n" +
      "开头写着：见字如面。\n" +
      "他读得很慢，像怕惊动什么。\n" +
      "信里没有提当年的事，只说院子里的桂花今年开得格外好。\n" +
      "末了是一句：如果你还在这座城里，就回来喝杯茶。\n" +
      "窗外的雨还在下，像有人把一整片云，慢慢拧成了水。\n" +
      "他合上信，没有再打开第二次。\n" +
      "有些话，读完就够了。",
  },
  {
    id: "c3",
    title: "第三章 · 天明",
    text:
      "雨是后半夜停的。\n" +
      "天亮时，屋檐的水已经收成了几条细线，落进青石缝里。\n" +
      "那人在茶馆坐了一整夜，茶续了四回。\n" +
      "临走时他从怀里掏出一块铜钱压在茶盏下——这是老规矩，不欠账。\n" +
      "“下一场雨，还会来吗？”\n" +
      "掌柜望着巷口，慢悠悠地说：“会啊。”\n" +
      "“那我也还会来坐坐。”\n" +
      "他撑开那把旧伞，走进初晴的雾里，背影一点点淡下去，\n" +
      "直到只剩巷口一盏还没灭的灯笼，孤零零地亮着。",
  },
];

// ---- 路由 ----------------------------------------------------------------
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/tts") {
      if (request.method === "POST") return handleTtsPost(request, env);
      if (request.method === "GET") return handleTtsGet(env, url);
      if (request.method === "OPTIONS") return corsResponse();
      return json({ error: "method not allowed" }, 405);
    }
    if (path === "/api/diag-tts") {
      return handleDiagTts(env, url);
    }
    if (path === "/api/diag-fetch") {
      return handleDiagFetch(url, env);
    }
    if (path === "/api/fetch-chapter") {
      return handleFetchChapter(url, env);
    }
    if (path === "/api/health") {
      return json({ ok: true, chapters: CHAPTERS.length, voices: VOICES.length });
    }
    if (path === "/api/chapters") {
      return json({
        chapters: CHAPTERS,
        voices: VOICES,
        styles: STYLES,
        defaultVoice: DEFAULT_VOICE,
        defaultStyle: DEFAULT_STYLE,
        ttsUrl: (env.TTS_URL || DEFAULT_TTS_URL).replace(/\/+$/, ""),
      });
    }
    return servePage();
  },
};

// 调 TTS：OpenAI 风格 POST JSON -> mp3 音频流，带上 CORS 头
// 请求体: { input, voice, speed?, pitch?, style? }（与 TTS Worker 的 /v1/audio/speech 一致）
async function callTts(env, opts) {
  const base = (env.TTS_URL || DEFAULT_TTS_URL).replace(/\/+$/, "");
  if (!base) {
    throw new TtsError(
      503,
      "TTS_URL 未配置：请自建 TTS（参考 https://github.com/wangwangit/tts），然后在 wrangler.toml [vars] 或 wrangler secret put TTS_URL 填入你的 TTS 域名"
    );
  }
  const body = { input: opts.text, voice: opts.voice || DEFAULT_VOICE };
  if (opts.speed) body.speed = Number(opts.speed);
  if (opts.pitch !== undefined && opts.pitch !== "") body.pitch = Number(opts.pitch);
  if (opts.style) body.style = opts.style;

  const upstream = await fetch(base + TTS_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!upstream.ok) {
    let msg = "";
    try {
      const errJson = await upstream.json();
      msg = (errJson.error && errJson.error.message) || JSON.stringify(errJson);
    } catch {
      msg = (await upstream.text().catch(() => "")).slice(0, 300);
    }
    throw new TtsError(upstream.status || 502, `TTS upstream ${upstream.status}: ${msg}`);
  }

  const audioType = upstream.headers.get("content-type") || "audio/mpeg";
  return new Response(upstream.body, {
    headers: {
      "content-type": audioType,
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
    },
  });
}

// POST /api/tts  body: { text, voice, style?, speed?, pitch? } -> 音频流
async function handleTtsPost(request, env) {
  if (request.method === "OPTIONS") return corsResponse();
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid json body" }, 400);
  }
  const text = (body.text || body.input || "").trim();
  if (!text) return json({ error: "missing text" }, 400);
  try {
    return await callTts(env, {
      text,
      voice: body.voice,
      style: body.style,
      speed: body.speed,
      pitch: body.pitch,
    });
  } catch (e) {
    if (e instanceof TtsError) return json({ error: e.message }, e.status);
    return json({ error: "tts proxy error: " + (e && e.message ? e.message : e) }, 502);
  }
}

// GET /api/tts?text=&voice=&style=&speed=&pitch=
async function handleTtsGet(env, url) {
  const text = (url.searchParams.get("text") || "").trim();
  if (!text) return json({ error: "missing text" }, 400);
  const p = url.searchParams;
  try {
    return await callTts(env, {
      text,
      voice: p.get("voice") || undefined,
      style: p.get("style") || undefined,
      speed: p.get("speed") || undefined,
      pitch: p.get("pitch") || undefined,
    });
  } catch (e) {
    if (e instanceof TtsError) return json({ error: e.message }, e.status);
    return json({ error: "tts proxy error: " + (e && e.message ? e.message : e) }, 502);
  }
}

function servePage() {
  return new Response(PAGE_HTML, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
    },
  });
}

function corsResponse() {
  return new Response(null, {
    status: 204,
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST, GET, OPTIONS",
      "access-control-allow-headers": "content-type",
    },
  });
}

class TtsError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// 临时诊断：看清生产 Worker 实际构造的 TTS URL 与上游返回
async function handleDiagTts(env, url) {
  const base = (env.TTS_URL || DEFAULT_TTS_URL).replace(/\/+$/, "");
  if (!base) return json({ error: "TTS_URL 未配置，无法诊断" }, 503);
  const ttsUrl = base + TTS_ENDPOINT;
  const body = { input: "诊断", voice: DEFAULT_VOICE, speed: 1 };
  const out = { ttsUrl, base, endpoint: TTS_ENDPOINT, envTtsUrl: env.TTS_URL || null };
  const variants = {
    "POST /v1/audio/speech": [base + TTS_ENDPOINT, "POST"],
    "POST /v1/audio/speech/": [base + TTS_ENDPOINT + "/", "POST"],
    "GET  /v1/audio/speech": [base + TTS_ENDPOINT, "GET"],
  };
  for (const [label, [u, m]] of Object.entries(variants)) {
    const r = await fetch(u, {
      method: m,
      headers: { "content-type": "application/json" },
      body: m === "POST" ? JSON.stringify(body) : undefined,
    });
    const btext = await r.text();
    out[label] = { status: r.status, contentType: r.headers.get("content-type"), bytes: btext.length, body: btext.slice(0, 160) };
  }
  return json(out);
}

// 诊断：在 CF 边缘实测目标站的抓取（不同请求头），用于判断是不是 CF 出口 IP 被 WAF 拦
async function handleDiagFetch(url, env) {
  const target = (url.searchParams.get("url") || "").trim();
  if (!target) return json({ error: "missing url param" }, 400);
  let pageUrl;
  try { pageUrl = new URL(target).href; } catch { return json({ error: "invalid url" }, 400); }
  const safe = isSafeTarget(pageUrl);
  if (!safe.ok) return json({ error: safe.why }, 403);

  const out = { target: pageUrl };
  const combos = {
    "no-UA": {},
    "UA-only": { "user-agent": WEB_UA },
    "UA+accept": { "user-agent": WEB_UA, accept: "text/html" },
    "UA+accept+referer": {
      "user-agent": WEB_UA, accept: "text/html",
      referer: new URL(pageUrl).origin + "/",
    },
    "UA+accept-lang": {
      "user-agent": WEB_UA, accept: "text/html", "accept-language": "zh-CN,zh;q=0.9",
    },
  };
  for (const [label, h] of Object.entries(combos)) {
    try {
      const r = await fetch(pageUrl, { method: "GET", headers: h });
      const t = await r.text();
      out[label] = {
        status: r.status,
        bytes: t.length,
        hasArticle: /class="[^"]*(?:content|chapter|reader|article|book)[^"]*"/i.test(t) && /<p[^>]*>/i.test(t),
        cfMitigated: r.headers.get("cf-mitigated") || "",
        bodyHead: t.slice(0, 80),
      };
    } catch (e) {
      out[label] = { status: "ERROR", message: String(e && e.message ? e.message : e) };
    }
  }
  return json(out);
}

// ---- 网页抓取（通用：任意小说网页，SSRF 防护 + 多策略正文提取） -------------
const WEB_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

// SSRF 防护：只放行公网 http(s)，拒绝内网/保留/本地地址
function isSafeTarget(u) {
  try {
    const p = new URL(u);
    if (p.protocol !== "http:" && p.protocol !== "https:") return { ok: false, why: "仅支持 http/https" };
    const host = p.hostname.toLowerCase();
    if (!host) return { ok: false, why: "缺少主机名" };
    if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".lan")) {
      return { ok: false, why: "拒绝本地/内网地址" };
    }
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) {
      const o = host.split(".").map(Number);
      const blocked =
        o[0] === 10 || o[0] === 127 || (o[0] === 169 && o[1] === 254) ||
        (o[0] === 172 && o[1] >= 16 && o[1] <= 31) || (o[0] === 192 && o[1] === 168) || o[0] === 0;
      if (blocked) return { ok: false, why: "拒绝内网/保留 IP" };
    }
    return { ok: true };
  } catch {
    return { ok: false, why: "无效 URL" };
  }
}

// 从一页 HTML 里抽正文段落（多策略，尽量适配各种小说站）
function extractParagraphs(html) {
  const doc = html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
  const strip = (s) => s
    .replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/&[#a-zA-Z0-9]+;/g, " ").replace(/[ \t]+/g, " ").trim();
  const isCjk = (s) => /[\u4e00-\u9fff]/.test(s);
  const parasFromWindow = (win) => {
    const pRe = /<p[^>]*>([\s\S]*?)<\/p>/gi; let m; const ps = [];
    while ((m = pRe.exec(win)) !== null) { const t = strip(m[1]); if (t && isCjk(t) && t.length >= 4) ps.push(t); }
    if (ps.length >= 5) return ps;
    return win.split(/\n+/).map((l) => strip(l)).filter((l) => l && isCjk(l) && l.length >= 4);
  };
  const anchors = [
    /class="chapter-detail-article/i,
    /<(?:div|section|article)[^>]*(?:id|class)="[^"]*(?:content|chapter|reader|article|book|main)[^"]*"/i,
    /<article[\s>]/i,
  ];
  for (const re of anchors) {
    const idx = doc.search(re);
    if (idx >= 0) { const ps = parasFromWindow(doc.substring(idx, idx + 500000)); if (ps.length >= 5) return ps; }
  }
  const allP = []; const gRe = /<p[^>]*>([\s\S]*?)<\/p>/gi; let gm;
  while ((gm = gRe.exec(doc)) !== null) { const t = strip(gm[1]); if (t && isCjk(t) && t.length >= 6) allP.push(t); }
  if (allP.length >= 5) return allP;
  return doc.split(/\n+/).map((l) => strip(l)).filter((l) => l && isCjk(l) && l.length >= 10);
}

// 导出纯函数，便于本地测试与复用
export { isSafeTarget, extractParagraphs, parseNovelPage };

// 解析一页小说：标题 / 正文段落 / 下一章链接
function parseNovelPage(html, pageUrl) {
  let title = "";
  const ct = html.match(/class="chapter-title"[^>]*>\s*([^<]{2,120})/i);
  if (ct) title = ct[1].trim();
  if (!title) { const h1 = html.match(/<h1[^>]*>\s*([^<]{2,120})/i); if (h1) title = h1[1].trim(); }
  if (!title) { const tm = html.match(/<title>([^<]+)/i); if (tm) title = tm[1].replace(/[-_|].*$/, "").trim(); }
  const paragraphs = extractParagraphs(html);
  const linkRe = /<a\b[^>]*\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let nextUrl = null; let nm;
  const kw = /下一章|下一话|下一节|下一篇|下一頁|next\s*(chapter|page|section|book)/i;
  while ((nm = linkRe.exec(html)) !== null) {
    const href = nm[1];
    if (!href || /^javascript/i.test(href)) continue;
    const innerText = nm[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (kw.test(innerText)) {
      nextUrl = href.startsWith("http") ? href : new URL(href, pageUrl).href;
      break;
    }
  }
  return { title, paragraphs, nextUrl };
}

async function handleFetchChapter(url, env) {
  const target = (url.searchParams.get("url") || "").trim();
  if (!target) return json({ error: "missing url param" }, 400);

  let pageUrl;
  try { pageUrl = new URL(target).href; } catch { return json({ error: "invalid url" }, 400); }

  const safe = isSafeTarget(pageUrl);
  if (!safe.ok) return json({ error: safe.why }, 403);

  // 抓取：带完整浏览器头的直连，403/429/5xx 瞬时拦截时自动退避重试；
  // 仍失败且配置了代理时降级走 FETCH_PROXY。
  const reqHeaders = {
    "user-agent": WEB_UA,
    accept: "text/html,application/xhtml+xml",
    "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
    referer: new URL(pageUrl).origin + "/",
  };
  let html = null;
  let lastErr = null;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const retryable = (code) => code === 403 || code === 429 || code === 502 || code === 503 || code === 504;

  // 带退避重试的抓取（应对 WAF 瞬时拦截 / 限流）
  const tryFetchRetry = async (u, maxTries = 3) => {
    let last = null;
    for (let t = 0; t < maxTries; t++) {
      try {
        const resp = await fetch(u, { method: "GET", headers: reqHeaders });
        if (resp.ok) return await resp.text();
        last = new Error("upstream HTTP " + resp.status);
        if (!retryable(resp.status) || t === maxTries - 1) throw last;
        await sleep(500 * Math.pow(2, t)); // 500ms -> 1000ms -> ...
      } catch (e) {
        last = e;
        if (t === maxTries - 1) break;
        await sleep(500 * Math.pow(2, t));
      }
    }
    throw last || new Error("upstream fetch failed");
  };

  const proxyBase = (env.FETCH_PROXY || "").trim();
  // 1) 直连（生产 Cloudflare 运行时解析宽松，通常成功；403 等瞬时拦截会重试）
  try { html = await tryFetchRetry(pageUrl); }
  catch (e) { lastErr = "direct: " + (e && e.message ? e.message : e); }
  // 2) 直连失败且配置了代理时，降级走代理
  if (!html && proxyBase) {
    const pu = proxyBase.includes("{url}")
      ? proxyBase.replace("{url}", encodeURIComponent(pageUrl))
      : proxyBase.replace(/\/+$/, "") + "/" + encodeURIComponent(pageUrl);
    try { html = await tryFetchRetry(pu); }
    catch (e) { lastErr = "proxy: " + (e && e.message ? e.message : e); }
  }
  if (!html) return json({ error: "抓取失败: " + (lastErr || "unknown") }, 502);

  const parsed = parseNovelPage(html, pageUrl);
  return json({
    title: parsed.title || "未知章节",
    paragraphs: parsed.paragraphs,
    nextUrl: parsed.nextUrl || null,
    sourceUrl: pageUrl,
    paraCount: parsed.paragraphs.length,
  });
}

// ---- HTML ----------------------------------------------------------------
// 注意：HTML 内容里不使用反引号或 ${}，以便用普通字符串拼接；
// 页面脚本用 var 与字符串拼接，避免模板字面量嵌套。
const PAGE_HTML =
'<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8">' +
'<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
'<title>有声小说 · Audio Novels</title><style>' +
'body{margin:0;background:#0f1117;color:#e8e9f0;font-family:-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;line-height:1.6;}' +
'.wrap{max-width:1100px;margin:0 auto;padding:24px 16px 64px;}' +
'header{text-align:center;margin-bottom:20px;}' +
'h1{font-size:26px;margin:0 0 4px;}.tag{color:#9a9db0;font-size:14px;}' +
'.layout{display:grid;grid-template-columns:320px 1fr;gap:16px;}' +
'@media(max-width:860px){.layout{grid-template-columns:1fr;}}' +
'.card{background:#1a1d27;border:1px solid #2a2e3e;border-radius:14px;padding:16px;}' +
'.chap-list{display:flex;flex-direction:column;gap:8px;}' +
'.chap{background:#232735;border:1px solid #2a2e3e;border-radius:10px;padding:12px;cursor:pointer;transition:.15s;}' +
'.chap:hover{border-color:#5b8cff;}.chap.active{border-color:#5b8cff;background:#1d2440;}' +
'.chap .t{font-weight:600;margin-bottom:4px;}.chap .p{color:#9a9db0;font-size:13px;}' +
'.chap .p i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#9a9db0;margin-right:6px;vertical-align:middle;}' +
'.chap .p.playing i{background:#4ade80;animation:pp 1s infinite;}@keyframes pp{50%{opacity:.3}}' +
'.custom{margin-top:14px;}.custom textarea{width:100%;min-height:84px;resize:vertical;background:#14161f;color:#e8e9f0;border:1px solid #2a2e3e;border-radius:8px;padding:10px;font:inherit;box-sizing:border-box;}' +
'.btn{display:inline-flex;align-items:center;gap:6px;background:#5b8cff;color:#fff;border:0;border-radius:8px;padding:9px 14px;cursor:pointer;font-size:14px;font-weight:600;}' +
'.btn:hover{background:#3a63c7;}.btn.ghost{background:transparent;border:1px solid #2a2e3e;color:#e8e9f0;}' +
'.reader .rt{font-size:20px;font-weight:700;margin:0 0 4px;}' +
'.reader .text{white-space:pre-wrap;background:#232735;border:1px solid #2a2e3e;border-radius:10px;padding:16px;font-size:16px;min-height:120px;}' +
'.para{padding:6px 8px;border-radius:6px;}.para.now{background:rgba(91,140,255,.14);}.para.now::before{content:"\\25B8 ";color:#5b8cff;}' +
'.controls{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:16px;padding:14px;background:#232735;border:1px solid #2a2e3e;border-radius:10px;box-sizing:border-box;}' +
'.playbtn{width:48px;height:48px;border-radius:50%;background:#5b8cff;color:#fff;border:0;font-size:18px;cursor:pointer;display:grid;place-items:center;}' +
'.playbtn:hover{background:#3a63c7;}' +
'.prog{flex:1;min-width:120px;}.prog .bar{height:6px;background:#0d0f16;border-radius:99px;overflow:hidden;cursor:pointer;}' +
'.prog .bar span{display:block;height:100%;width:0;background:#5b8cff;}.prog .tm{font-size:12px;color:#9a9db0;display:flex;justify-content:space-between;margin-top:4px;}' +
'select,input[type=range]{accent-color:#5b8cff;background:#14161f;color:#e8e9f0;border:1px solid #2a2e3e;border-radius:8px;padding:8px;box-sizing:border-box;}' +
'input[type=range]{width:80px;padding:2px;}' +
'label{font-size:13px;color:#9a9db0;}' +
'.volwrap{display:flex;align-items:center;gap:8px;}' +
'.status{font-size:13px;color:#9a9db0;margin-top:8px;}.status.err{color:#f87171;}.status.ok{color:#4ade80;}' +
'.hint{color:#9a9db0;font-size:12px;margin-top:14px;line-height:1.6;}' +
'.hint code{background:#14161f;padding:2px 5px;border-radius:4px;}' +
'.empty{color:#9a9db0;text-align:center;padding:40px 0;}' +
'</style></head><body><div class="wrap">' +
'<header><h1>有声小说</h1><div class="tag">Cloudflare Worker · TTS 语音朗读</div></header>' +
'<div class="layout"><aside><div class="card">' +
'<div style="font-weight:700;margin-bottom:10px;">章节列表</div>' +
'<div class="chap-list" id="chapList"></div>' +
'<div class="custom"><div style="font-weight:700;margin-bottom:8px;">粘贴自定义文本</div>' +
'<textarea id="customText" placeholder="粘贴一段小说文本，然后点击朗读…"></textarea>' +
'<button class="btn ghost" style="width:100%;margin-top:8px;" id="playCustom">朗读这段文本</button></div>' +
'<div class="custom"><div style="font-weight:700;margin-bottom:8px;">网页有声（七猫）</div>' +
'<input type="url" id="webUrl" placeholder="https://www.qimao.com/reader/index/195958/" style="width:100%;box-sizing:border-box;background:#14161f;color:#e8e9f0;border:1px solid #2a2e3e;border-radius:8px;padding:10px;font:inherit;">' +
'<label style="display:flex;align-items:center;gap:6px;margin:8px 0;cursor:pointer;"><input type="checkbox" id="autoNext" checked> 读完自动抓下一章（连读）</label>' +
'<button class="btn" style="width:100%;" id="playWeb">抓取并朗读</button>' +
'<div class="hint" style="margin-top:8px;">支持抓取任意公网小说网页（qimao 等），服务端抓取规避跨域；内网/保留地址会被 SSRF 防护拦截。部分站会拒数据中心 IP，若抓不到可换一个。</div></div>' +
'</div></aside><main><div class="card reader">' +
'<div class="rt" id="rTitle">选择一个章节开始听</div>' +
'<div class="text" id="rText"><div class="empty">← 从左侧选择章节，或粘贴自定义文本</div></div>' +
'<div class="controls">' +
'<button class="playbtn" id="playBtn" title="播放/暂停">▶</button>' +
'<div class="prog"><div class="bar" id="bar"><span id="pFill"></span></div>' +
'<div class="tm"><span id="pCur">00:00</span><span id="pTotal">00:00</span></div></div>' +
'<label>语音 <select id="voice"></select></label>' +
'<label>风格 <select id="style"></select></label>' +
'<label>语速 <input type="range" id="speed" min="0.5" max="2" step="0.25" value="1"><span id="speedVal" style="font-size:12px;color:#9a9db0;">1x</span></label>' +
'<label>音调 <input type="range" id="pitch" min="-50" max="50" step="25" value="0"><span id="pitchVal" style="font-size:12px;color:#9a9db0;">0</span></label>' +
'<div class="volwrap">音量 <input type="range" id="vol" min="0" max="1" step="0.05" value="1"></div>' +
'</div><div class="status" id="status">就绪</div>' +
'</div><div class="card" style="margin-top:16px;">' +
'<div style="font-weight:700;margin-bottom:6px;">关于 TTS 接口配置</div>' +
'<div class="hint">本页面通过 <code>/api/tts</code> 代理调用你的 TTS Worker（<code>POST /v1/audio/speech</code>，OpenAI 风格，返回 mp3，无需 API Key）。' +
'请求参数为 <code>{input, voice, speed, pitch, style}</code>。若你的 TTS 音色/风格有变，修改 <code>worker.js</code> 顶部的 <code>VOICES</code>、<code>STYLES</code>、<code>DEFAULT_VOICE</code>、<code>DEFAULT_STYLE</code>，再用 <code>wrangler deploy</code> 重新部署。' +
'可在 <code>wrangler.toml</code> 的 <code>[vars]</code> 里设置 <code>TTS_URL</code>；未设置则用代码里的默认值。</div></div>' +
'</main></div></div><script>' +
'var state={items:[],idx:-1,playing:false,paused:false,_chapters:[],_activeChapId:null};' +
'var $=function(i){return document.getElementById(i);};' +
'var audio=null;' +
'var styleSel=document.getElementById("style");' +
'var ttsUrl="";' +
'var webState={url:null,title:"",paraCursor:0};' +
'var status=document.getElementById("status"),playBtn=document.getElementById("playBtn"),voiceSel=document.getElementById("voice"),speedEl=document.getElementById("speed"),volEl=document.getElementById("vol"),pitchEl=document.getElementById("pitch"),speedVal=document.getElementById("speedVal"),pitchVal=document.getElementById("pitchVal"),pFill=document.getElementById("pFill"),pCur=document.getElementById("pCur"),pTotal=document.getElementById("pTotal"),bar=document.getElementById("bar"),chapList=document.getElementById("chapList"),rText=document.getElementById("rText"),rTitle=document.getElementById("rTitle"),customText=document.getElementById("customText"),playCustom=document.getElementById("playCustom"),webUrl=document.getElementById("webUrl"),playWeb=document.getElementById("playWeb"),autoNext=document.getElementById("autoNext");' +
'function fmt(s){s=Math.max(0,s|0);var m=(s/60|0),x=(s%60);return (m<10?"0":"")+m+":"+(x<10?"0":"")+x;}' +
'function setStatus(m,c){status.textContent=m;status.className="status"+(c?" "+c:"");}' +
'function stopAll(){state.playing=false;state.paused=false;if(audio){audio.pause();}playBtn.textContent="▶";' +
'document.querySelectorAll(".chap.playing").forEach(function(e){e.classList.remove("playing");});' +
'document.querySelectorAll(".para.now").forEach(function(e){e.classList.remove("now");});}' +
'function setNow(p){document.querySelectorAll(".para.now").forEach(function(e){e.classList.remove("now");});if(p){p.classList.add("now");}}' +
'function renderChapters(ch){chapList.innerHTML="";ch.forEach(function(c){var d=document.createElement("div");d.className="chap";d.dataset.id=c.id;'+
'd.innerHTML=\'<div class="t"></div><div class="p"><i></i><span>未播放</span></div>\';d.querySelector(".t").textContent=c.title;'+
'd.addEventListener("click",function(){loadChap(c.id);});chapList.appendChild(d);});}' +
'function renderParas(text){var parts=text.split("\\n").map(function(s){return s.trim();}).filter(Boolean);rText.innerHTML="";'+
'parts.forEach(function(p,i){var div=document.createElement("div");div.className="para";div.dataset.i=i;div.textContent=p;rText.appendChild(div);});'+
'state.items=parts;state.idx=-1;state.playing=false;state.paused=false;pFill.style.width="0";pCur.textContent="00:00";pTotal.textContent="00:00";playBtn.textContent="▶";}' +
'function loadChap(id){stopAll();state._activeChapId=id;state._onChapterEnd=null;var c=state._chapters.find(function(x){return x.id===id;});if(!c)return;'+
'rTitle.textContent=c.title;document.querySelectorAll(".chap").forEach(function(el){el.classList.toggle("active",el.dataset.id===id);});'+
'renderParas(c.text);setStatus("已加载「"+c.title+"」，点击 ▶ 开始朗读","ok");}' +
'function markChap(id){document.querySelectorAll(".chap").forEach(function(el){if(el.dataset.id===id){el.classList.add("playing");}});}' +
'' +
'function fetchTtsBlob(text,voice,style,speed,pitch){' +
'var payload={input:text,voice:voice};' +
'if(speed){payload.speed=Number(speed);}if(style){payload.style=style;}if(pitch){payload.pitch=Number(pitch);}' +
'var direct=ttsUrl?ttsUrl+"/v1/audio/speech":"";' +
'var tries=[];' +
'if(direct){tries.push(function(){return fetch(direct,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});});}' +
'tries.push(function(){return fetch("/api/tts",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({text:text,voice:voice,style:style,speed:speed,pitch:pitch})});});' +
'function attempt(n){' +
'if(n>=tries.length){return Promise.reject(new Error("TTS 直连与代理均失败"));}' +
'return tries[n]().then(function(res){if(res.ok){return res.blob();}' +
'return res.text().then(function(txt){if(n<tries.length-1){return attempt(n+1);}throw new Error(txt||("HTTP "+res.status));});});}' +
'return attempt(0);'+
'}' +
'function playPara(i){if(i>=state.items.length){state.idx=-1;state.playing=false;stopAll();' +
'if(state._onChapterEnd){state._onChapterEnd();}else{setStatus("本段朗读结束","ok");}' +
'return;}' +
'var text=state.items[i];var paraEl=document.querySelector(".para[data-i=\\""+i+"\\"]");if(paraEl){setNow(paraEl);}' +
'state.idx=i;var voice=voiceSel.value;var speed=speedEl.value;var pitch=pitchEl.value;setStatus("正在生成第 "+(i+1)+" 段语音…");' +
'fetchTtsBlob(text,voice,styleSel.value,parseFloat(speed),parseFloat(pitch))' +
'.then(function(blob){var url=URL.createObjectURL(blob);var a=new Audio(url);a.preload="auto";a.volume=parseFloat(volEl.value);'+
'audio=a;a.onended=function(){URL.revokeObjectURL(url);playPara(i+1);};' +
'a.onplay=function(){};state.playing=true;state.paused=false;playBtn.textContent="❚❚";'+
'a.ontimeupdate=function(){pCur.textContent=fmt(a.currentTime||0);pFill.style.width=((a.currentTime||0)/(a.duration||1)*100)+"%";};'+
'if(state._activeChapId){markChap(state._activeChapId);}' +
'a.play().catch(function(){});setStatus("正在朗读第 "+(i+1)+" 段","ok");'+
'return new Promise(function(r){a.oncanplaythrough=r;});})' +
'.catch(function(e){state.playing=false;stopAll();setStatus("朗读出错："+e.message,"err");});}' +
'function togglePlay(){if(state.items.length===0){setStatus("请先选择章节或粘贴文本","err");return;}'+
'if(state.paused){audio.play().catch(function(){});state.paused=false;playBtn.textContent="❚❚";setStatus("继续朗读");}'+
'else if(state.playing){audio.pause();state.paused=true;playBtn.textContent="▶";setStatus("已暂停");}' +
'else{playPara(0);}}' +
'playBtn.onclick=togglePlay;' +
'bar.onclick=function(e){if(!audio||!audio.duration)return;var r=e.currentTarget.getBoundingClientRect();audio.currentTime=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*(audio.duration||0);};' +
'volEl.oninput=function(){if(audio){audio.volume=parseFloat(volEl.value);}};' +
'speedEl.oninput=function(){if(speedVal){speedVal.textContent=parseFloat(speedEl.value)+"x";}};' +
'pitchEl.oninput=function(){if(pitchVal){pitchVal.textContent=pitchEl.value;}};' +
'function customPlay(){var t=customText.value.trim();if(!t){setStatus("请粘贴要朗读的文本","err");return;}'+
'stopAll();state._activeChapId=null;state._onChapterEnd=null;document.querySelectorAll(".chap").forEach(function(el){el.classList.remove("active");});'+
'rTitle.textContent="自定义文本";renderParas(t);setStatus("正在朗读…");playPara(0);}' +
'playCustom.onclick=customPlay;' +
'' +
'function onChapterEnd(){' +
'if(!webState.url){return;}' +
'if(autoNext.checked && webState.nextUrl){' +
'setStatus("本章结束，正在抓取下一章…");' +
'loadWebChap(webState.nextUrl).catch(function(e){stopAll();setStatus("抓取下一章失败："+e.message,"err");});' +
'}else{setStatus("朗读结束","ok");}' +
'}' +
'async function loadWebChap(u,attempt){' +
'attempt=attempt||0;' +
'if(attempt===0){stopAll();}' +
'webState.url=u;webState.nextUrl=null;webState.title="";' +
'state._activeChapId=null;state._onChapterEnd=null;' +
'document.querySelectorAll(".chap").forEach(function(el){el.classList.remove("active");});' +
'rTitle.textContent="抓取中…";setStatus("正在抓取："+(attempt>0?("（第 "+(attempt+1)+" 次重试）"):"")+u);' +
'const r=await fetch("/api/fetch-chapter?url="+encodeURIComponent(u));' +
'if(!r.ok){let t=await r.text().catch(function(){return "";});' +
'if(attempt<3){var waits=[6000,15000,30000];setStatus("抓取被拒（WAF/限流），"+(waits[attempt]/1000)+" 秒后自动重试…");await new Promise(function(res){setTimeout(res,waits[attempt]);});return loadWebChap(u,attempt+1);}' +
'throw new Error("已自动重试 3 次仍失败，该站可能限流 Cloudflare 出口 IP。可稍后再点一次，或换一本书。");}' +
'const d=await r.json();' +
'if(!d.paragraphs||!d.paragraphs.length){throw new Error("未抓到正文（该页可能需要登录或结构已变化）");}' +
'webState.nextUrl=d.nextUrl;webState.title=d.title;' +
'rTitle.textContent=d.title;renderParas(d.paragraphs.join("\\n"));' +
'state._onChapterEnd=onChapterEnd;' +
'setStatus("已抓到「"+d.title+" · "+d.paraCount+" 段」，开始朗读","ok");' +
'playPara(0);' +
'}' +
'playWeb.onclick=function(){' +
'const u=webUrl.value.trim();' +
'if(!u){setStatus("请填写网页地址","err");return;}' +
'loadWebChap(u).catch(function(e){stopAll();setStatus("抓取失败："+e.message,"err");});' +
'};' +
'fetch("/api/chapters").then(function(r){return r.json();}).then(function(d){'+
'state._chapters=d.chapters;renderChapters(d.chapters);voiceSel.innerHTML="";'+
'd.voices.forEach(function(v){var o=document.createElement("option");o.value=v.id;o.textContent=v.name;voiceSel.appendChild(o);});'+
'voiceSel.value=d.defaultVoice||(d.voices[0]&&d.voices[0].id);'+
'ttsUrl=d.ttsUrl||"";'+
'if(d.styles){styleSel.innerHTML="";d.styles.forEach(function(v){var o=document.createElement("option");o.value=v.id;o.textContent=v.name;styleSel.appendChild(o);});styleSel.value=d.defaultStyle||(d.styles[0]&&d.styles[0].id);}' +
'if(d.chapters[0]){loadChap(d.chapters[0].id);}}).catch(function(e){setStatus("加载章节失败："+e.message,"err");});' +
'</script></body></html>';
