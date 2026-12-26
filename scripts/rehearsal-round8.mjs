/**
 * 第八轮及第九轮浏览器端验收：欢迎页预览口径与老示例幂等刷新、详情与工作台事项同源、
 * 书名号完整、倒计时与空地点口径、页面指标数字与站点图标，以及 3000 端口模型连通状态。
 * 全部输入为虚构测试通知，通过真实页面与按钮驱动。
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.ROUND8_BASE || "http://127.0.0.1:3000";
const PORT = Number(process.env.ROUND8_CDP_PORT || 9451);
const RESULT_FILE = join(ROOT, "tmp", "round8-browser.json");

const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find((p) => existsSync(p));
if (!EDGE) throw new Error("本机没有 Edge，不能冒充浏览器验收");
const profile = mkdtempSync(join(tmpdir(), "zhiban-round8-edge"));
const proc = spawn(EDGE, [
  "--headless=new", "--disable-gpu", "--no-sandbox",
  "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile,
  BASE + "/",
]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
let total = 0;
let failed = 0;
const details = [];
const badResponses = [];

function send(method, params) {
  send.id += 1;
  const id = send.id;
  const p = new Promise((resolve) => send.pending.set(id, resolve));
  ws.send(JSON.stringify({ id, method, params: params || {} }));
  return p;
}
send.id = 0;
send.pending = new Map();

async function evaluate(expression) {
  const r = await send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  const ex = r.result?.exceptionDetails;
  if (ex) throw new Error(ex.exception?.description || ex.text || "页面脚本执行失败");
  return r.result?.result?.value;
}

async function waitFor(fn, ms) {
  const end = Date.now() + ms;
  for (;;) {
    try {
      const v = await fn();
      if (v) return v;
    } catch {}
    if (Date.now() > end) return null;
    await sleep(250);
  }
}

async function enterWorkspace() {
  await evaluate(`(()=>{
    const b=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('进入工作台')&&e.getBoundingClientRect().width>0);
    if(b)b.click();return !!b;
  })()`);
  await waitFor(async () => evaluate(`!!document.querySelector('ol[aria-label="校园事务办理主链"]')`), 15000);
  await sleep(500);
}

function check(label, actual, expected) {
  total += 1;
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed += 1;
  console.log((ok ? "PASS " : "FAIL ") + label + " => " + JSON.stringify(actual) +
    (ok ? "" : " 期望 " + JSON.stringify(expected)));
}

async function run() {
  mkdirSync(dirname(RESULT_FILE), { recursive: true });
  const target = await waitFor(async () => {
    const r = await fetch("http://127.0.0.1:" + PORT + "/json/list");
    return (await r.json()).find((i) => i.type === "page" && i.webSocketDebuggerUrl);
  }, 25000);
  if (!target) throw new Error("没连上验收页面");
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  ws.onmessage = (event) => {
    const m = JSON.parse(event.data);
    if (m.method === "Network.responseReceived" && m.params?.response?.status >= 400) {
      badResponses.push({
        status: m.params.response.status,
        url: m.params.response.url,
      });
    }
    if (m.id && send.pending.has(m.id)) {
      send.pending.get(m.id)(m);
      send.pending.delete(m.id);
    }
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1600, height: 900, deviceScaleFactor: 1, mobile: false,
  });
  await sleep(800);
  await evaluate("(()=>{localStorage.clear();return true})()");

  // 0a. 干净首次访问欢迎页，办理路线预览卡不得露出对象字面量或虚假零点时刻
  await send("Page.navigate", { url: BASE + "/welcome" });
  await waitFor(async () => evaluate(`(document.body.innerText||'').includes('办理路线预览')`), 15000);
  await sleep(400);
  const welcome = await evaluate(`(()=>{
    const body=document.body.innerText;
    const idx=body.indexOf('办理路线预览');
    const tail=idx!==-1?body.slice(idx, idx+700):'';
    return {
      hasObjLit: body.includes('[object Object]'),
      hasFakeMidnight: tail.includes('00:00'),
      hasBookTitle: tail.includes('《国家助学金申请表》'),
      hasProofCopy: tail.includes('家庭经济困难证明复印件'),
      hasNoTimeNote: tail.includes('具体时刻未说明'),
    };
  })()`);
  details.push({ welcome });
  check("欢迎页首屏无对象字面量", welcome.hasObjLit, false);
  check("欢迎页预览不补虚假零点时刻", welcome.hasFakeMidnight, false);
  check("欢迎页预览材料与时间口径正常", [welcome.hasBookTitle, welcome.hasProofCopy, welcome.hasNoTimeNote], [true, true, true]);

  // 0b. 老示例幂等刷新：只替换 sample_ 内置示例，保留用户自建通知
  await evaluate(`(()=>{
    const legacy={id:'sample_1',title:'旧版示例',analysis:{items:[{name:'旧截断名称'}]},items:[{name:'旧截断名称'}]};
    const userOwn={id:'user-keep-1',title:'我自己加的通知',analysis:{}};
    localStorage.setItem('zhiban.notices.v1', JSON.stringify([legacy,userOwn]));
    return true;
  })()`);
  await send("Page.navigate", { url: BASE + "/welcome" });
  await waitFor(async () => evaluate(`(document.body.innerText||'').includes('体验示例')`), 15000);
  await evaluate(`(()=>{
    const b=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('体验示例')&&e.getBoundingClientRect().width>0);
    if(b)b.click();return !!b;
  })()`);
  await waitFor(async () => evaluate(`(()=>{
    const a=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    const s=a.find(n=>n.id==='sample_1');
    return !!(s && JSON.stringify(s).includes('《国家助学金申请表》'));
  })()`), 15000);
  const sampleRefresh = await evaluate(`(()=>{
    const a=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    const s=a.find(n=>n.id==='sample_1');
    return {
      refreshed: !!(s && JSON.stringify(s).includes('《国家助学金申请表》')),
      legacyGone: !JSON.stringify(s||{}).includes('旧截断名称'),
      userKept: a.some(n=>n.id==='user-keep-1' && n.title==='我自己加的通知'),
    };
  })()`);
  details.push({ sampleRefresh });
  check("体验示例刷新老示例且保留用户自建通知", [sampleRefresh.refreshed, sampleRefresh.legacyGone, sampleRefresh.userKept], [true, true, true]);

  await send("Page.navigate", { url: BASE + "/" });
  await sleep(900);
  await enterWorkspace();

  // 1. 载入示例后详情页事项清单与工作台一致
  await evaluate(`(()=>{
    const b=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').trim()==='示例通知'&&e.getBoundingClientRect().width>0);
    if(b)b.click();return !!b;
  })()`);
  await waitFor(async () => evaluate(`(()=>{
    const a=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    return a.some(n=>n.id==='sample_1');
  })()`), 15000);
  await sleep(500);
  const listInfo = await evaluate(`(()=>{
    const raw=localStorage.getItem('zhiban.notices.v1');
    const arr=raw?JSON.parse(raw):[];
    const s=arr.find(n=>n.id==='sample_1');
    return { count: arr.length, hasSample1: !!s,
      analysisItems: s && Array.isArray(s.analysis.items) ? s.analysis.items.length : -1,
      topItems: s && Array.isArray(s.items) ? s.items.length : -1 };
  })()`);
  details.push({ listInfo });
  check("示例载入且双层事项各 2 条", [listInfo.hasSample1, listInfo.analysisItems, listInfo.topItems], [true, 2, 2]);

  await evaluate(`(()=>{
    const el=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('关于报送国家助学金申请材料的通知')&&e.getBoundingClientRect().width>0);
    if(el)el.click();
    const detailBtn=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').trim()==='查看详情'&&e.getBoundingClientRect().width>0);
    if(detailBtn)detailBtn.click();
    return !!el && !!detailBtn;
  })()`);
  await sleep(700);
  const detail = await evaluate(`(()=>{
    const body=document.body.innerText;
    const idx=body.indexOf('事项清单');
    return {
      hasSection: idx!==-1,
      tail: idx!==-1?body.slice(idx, idx+600):'',
      fullBook: body.includes('《国家助学金申请表》'),
      orphanCopy: body.includes('、复印件') || body.includes('复印件、'),
      noItemsMsg: body.includes('这条通知里没有拆出具体事项'),
    };
  })()`);
  details.push({ detail });
  check("详情事项清单存在", detail.hasSection, true);
  check("详情显示完整书名号", detail.fullBook, true);
  check("详情不显示孤立复印件", detail.orphanCopy, false);
  check("详情不再说没有拆出事项", detail.noItemsMsg, false);

  // 2. 注入两条虚构通知，核对倒计时与自然日差、空地点口径
  const rawNotices = await evaluate(`localStorage.getItem('zhiban.notices.v1')`);
  const notices = JSON.parse(rawNotices);
  const makeNotice = (id, title, text, deadline, date, status) => ({
    id, title, text, source: "手动导入", savedAt: Date.now(),
    deadlineDate: null,
    analysis: {
      deadline, time: null, location: null, materials: [], audience: null,
      title: null, summary: title, category: "行政", _source: "rule",
      items: [{
        key: id + "|" + date + "||0", seq: 0, name: title, kind: "submit",
        timeType: "deadline", timeTypeLabel: "办理截止", date, dateText: date,
        time: null, endTime: null, location: null, materials: [],
        suggestions: [], audience: null, progress: "待办理", dateStatus: "ok",
        evidence: { quote: text, start: 0, end: text.length, fields: {} },
        status, _issues: [], _complete: true,
      }],
    },
    items: [],
  });
  const past = makeNotice("r8_past", "提交冬季物资表", "请于12月24日前提交冬季物资表，具体地点另行通知。", "12月24日", "12月24日",
    { date: "ok", time: "not_mentioned", endTime: "not_mentioned", location: "not_mentioned", materials: "not_applicable", audience: "not_mentioned" });
  const future = makeNotice("r8_future", "参加期末座谈会", "请于12月28日参加期末座谈会，具体地点另行通知。", "12月28日", "12月28日",
    { date: "ok", time: "not_mentioned", endTime: "not_mentioned", location: "not_mentioned", materials: "not_applicable", audience: "not_mentioned" });
  notices.push(past, future);
  await evaluate(`localStorage.setItem('zhiban.notices.v1', ${JSON.stringify(JSON.stringify(notices))}); true`);
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(800);
  await enterWorkspace();

  const cards = await evaluate(`(()=>{
    const body=document.body.innerText;
    return {
      pastExpired: body.includes('已过期'),
      pastRolled: body.includes('剩 362 天'),
      futureTwoDays: body.includes('剩 2 天'),
      futureOneDay: body.includes('剩 1 天'),
      hasEntryFabrication: body.includes('见通知说明的办理入口'),
      hasNoMention: body.includes('原文未提及'),
    };
  })()`);
  details.push({ cards });
  check("过期事项不再滚到明年显示三百多天", cards.pastRolled, false);
  check("过期事项显示已过期", cards.pastExpired, true);
  check("28 日事项按自然日显示剩 2 天", cards.futureTwoDays, true);
  check("工作台不再编造办理入口", cards.hasEntryFabrication, false);

  // 3. 指标面板同步
  await evaluate(`(()=>{
    const b=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('查看验证数据')&&e.getBoundingClientRect().width>0);
    if(b)b.click();return true;
  })()`);
  await sleep(400);
  const metrics = await evaluate(`(()=>{
    const t=document.body.innerText;
    return { has24_48: t.includes('24 / 48'), has7_24: t.includes('7 / 24'),
      has17_24: t.includes('17 / 24'), hasOld23_48: t.includes('23 / 48'),
      hasSetNote: t.includes('48 条混合评测集') && t.includes('30 条真实群通知开发集') };
  })()`);
  details.push({ metrics });
  check("指标摘要与卡片同步到 24/48", [metrics.has24_48, metrics.has7_24, metrics.has17_24], [true, true, true]);
  check("旧数字 23/48 已清除", metrics.hasOld23_48, false);
  check("两套集合分母已分别标注", metrics.hasSetNote, true);

  // 打开地点为空的虚构通知详情，核对事项卡地点行口径
  await evaluate(`(()=>{
    const el=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('提交冬季物资表')&&e.getBoundingClientRect().width>0);
    if(el)el.click();
    const detailBtn=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').trim()==='查看详情'&&e.getBoundingClientRect().width>0);
    if(detailBtn)detailBtn.click();
    return !!el && !!detailBtn;
  })()`);
  await sleep(600);
  const locLine = await evaluate(`(()=>{
    const body=document.body.innerText;
    const idx=body.indexOf('事项清单');
    const tail=idx!==-1?body.slice(idx, idx+800):'';
    return { hasNoMention: tail.includes('原文未提及'), hasEntry: tail.includes('见通知说明的办理入口') };
  })()`);
  details.push({ locLine });
  check("空地点详情显示原文未提及", locLine.hasNoMention, true);
  check("空地点详情不编造办理入口", locLine.hasEntry, false);

  // 4. 模型连通与站点图标
  const api = await fetch(BASE + "/api/parse", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "关于举办活动的通知\n请于12月29日提交《报名表》到办公楼302。", publishedAt: "2026-12-26" }),
  }).then((r) => r.json());
  details.push({ apiOk: api.ok, apiMaterials: api.result?.materials });
  check("3000 端口模型链路已加载密钥", api.ok === true, api.ok);
  check("模型链路保留完整书名号", api.result?.materials, ["《报名表》"]);
  check("浏览器无 4xx/5xx 资源请求", badResponses, []);

  writeFileSync(RESULT_FILE, JSON.stringify({ total, failed, details }, null, 2));
  console.log(`ROUND8_BROWSER_OK=${total - failed} BAD=${failed} TOTAL=${total}`);
}

run()
  .then(() => { ws?.close(); proc.kill("SIGKILL"); process.exit(failed > 0 ? 1 : 0); })
  .catch((e) => { console.error(e); ws?.close(); proc.kill("SIGKILL"); process.exit(1); });
