/**
 * 人工纠正、首屏折叠和窄屏键盘真实浏览器验收。
 * 前置：生产服务已在 BASE 启动。全部输入均为虚构内容，不读取真实通知。
 */
import { spawn } from "node:child_process";
import { writeFileSync, existsSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.UI_BASE || "http://127.0.0.1:3000";
const PORT = Number(process.env.UI_CDP_PORT || 9391);
const RESULT_FILE = process.env.UI_RESULT || join(ROOT, "tmp", "correction-ui-results.json");
const ORIGINAL = "关于举办校园创新作品说明会的通知\n请感兴趣的同学于2027年1月8日17:00前将报名表交至创新服务中心A201。说明会定于2027年1月10日14:00在创新楼报告厅举行，请参加同学携带学生证。";
const STAGES = ["首屏", "纠正", "同步", "窄屏", "键盘"];
const results = { base: BASE, fictional: true, stages: {}, screenshots: [], fatal: "" };
for (const name of STAGES) results.stages[name] = { assertions: [], failed: 0 };

const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find((p) => existsSync(p));
if (!EDGE) throw new Error("本机没有 Edge，不能冒充浏览器验收");

const profile = mkdtempSync(join(tmpdir(), "zhiban-correction-edge"));
const proc = spawn(EDGE, [
  "--headless=new", "--disable-gpu", "--no-sandbox",
  "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile,
  BASE + "/welcome",
]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let ws;

function check(stage, label, condition, actual) {
  const row = { label, pass: Boolean(condition), actual: actual === undefined ? null : actual };
  results.stages[stage].assertions.push(row);
  if (!row.pass) results.stages[stage].failed += 1;
}
function send(method, params) {
  send.id += 1;
  const id = send.id;
  const promise = new Promise((resolve) => send.pending.set(id, resolve));
  ws.send(JSON.stringify({ id, method, params: params || {} }));
  return promise;
}
send.id = 0;
send.pending = new Map();
async function evaluate(expression) {
  const response = await send("Runtime.evaluate", {
    expression, awaitPromise: true, returnByValue: true,
  });
  const exception = response.result?.exceptionDetails;
  if (exception) throw new Error(exception.exception?.description || exception.text || "页面脚本执行失败");
  return response.result?.result?.value;
}
async function shot(seq, tag) {
  const file = join(ROOT, "docs", "screens", "2026-12-21-" + seq + "-correction-ui-" + tag + ".png");
  const response = await send("Page.captureScreenshot", { format: "png" });
  if (!response.result?.data) throw new Error("截图失败 " + tag);
  writeFileSync(file, Buffer.from(response.result.data, "base64"));
  results.screenshots.push(file);
}
async function waitFor(fn, ms) {
  const end = Date.now() + ms;
  for (;;) {
    try { const value = await fn(); if (value) return value; } catch {}
    if (Date.now() > end) return null;
    await sleep(250);
  }
}
async function editField(fieldLabel, value) {
  return evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const edit=document.querySelector('button[aria-label="修改事项1${fieldLabel}"]');
    if(!edit||edit.getBoundingClientRect().width===0)return {stage:'edit',label:${JSON.stringify(fieldLabel)},found:false};
    edit.click();await sleep(250);
    const input=document.querySelector('input[aria-label="事项1${fieldLabel}输入"]');
    if(!input)return {stage:'input',label:${JSON.stringify(fieldLabel)},found:false};
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(value)});
    input.dispatchEvent(new Event('input',{bubbles:true}));await sleep(150);
    const save=document.querySelector('button[aria-label="保存事项1${fieldLabel}"]');
    if(!save)return {stage:'save',label:${JSON.stringify(fieldLabel)},found:false};
    save.click();await sleep(400);
    return {stage:'done',label:${JSON.stringify(fieldLabel)},found:true,error:document.body.innerText.includes('格式不正确')};
  })()`);
}

async function run() {
  const target = await waitFor(async () => {
    const response = await fetch("http://127.0.0.1:" + PORT + "/json/list");
    return (await response.json()).find((item) => item.type === "page" && item.webSocketDebuggerUrl);
  }, 25000);
  if (!target) throw new Error("没连上验收页面");
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && send.pending.has(message.id)) {
      send.pending.get(message.id)(message);
      send.pending.delete(message.id);
    }
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
  await sleep(1200);
  await evaluate("(()=>{localStorage.clear();return true})()");
  await send("Page.navigate", { url: BASE + "/welcome" });
  await sleep(1400);

  const firstScreen = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const visible=(e)=>e&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>visible(e)&&(e.textContent||'').includes(t));
    const enter=btn('进入工作台');if(!enter)return {entered:false};enter.click();await sleep(1000);
    const toggle=document.querySelector('button[aria-expanded]');
    const collapsed=toggle&&toggle.getAttribute('aria-expanded')==='false'&&!(document.body.innerText||'').includes('141 / 160');
    toggle.click();await sleep(300);
    const body=document.body.innerText||'';
    return {
      entered:true,collapsed,
      expanded:toggle.getAttribute('aria-expanded')==='true',
      // 144 链已按 npm run eval 现场实跑同步到 24 / 48 与独立评测组 7 / 24，
      // 旧断言 23 / 48 与独立组 6 / 24 属过期口径，不是放宽断言。
      values:['85 / 91','68 / 70','132 / 0','24 / 48','30 / 30','141 / 160'].every(v=>body.includes(v)),
      independent:body.includes('独立评测组 7 / 24') && body.includes('开发调试组 17 / 24'),
      boundary:body.includes('实际结果以官方原渠道为准'),
      overflow:document.documentElement.scrollWidth>innerWidth
    };
  })()`);
  check("首屏", "进入工作台后详细指标默认收起", firstScreen?.entered && firstScreen?.collapsed, firstScreen);
  check("首屏", "展开后六项数据与独立口径完整可见", firstScreen?.expanded && firstScreen?.values && firstScreen?.independent, firstScreen);
  check("首屏", "主链边界可见且1280无横向溢出", firstScreen?.boundary && !firstScreen?.overflow, firstScreen);
  await shot(190, "首屏数据-1280");

  const demo = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const visible=(e)=>e&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>visible(e)&&(e.textContent||'').includes(t));
    const demo=btn('载入演示案例');if(!demo)return {demo:false};demo.click();await sleep(500);
    const date=document.querySelector('#notice-publish-date');
    const ta=Array.from(document.querySelectorAll('textarea')).find(visible);
    if(!date||!ta)return {demo:true,fields:false};
    const text=ta.value;const published=date.value;
    const parse=btn('开始解析');if(!parse||parse.disabled)return {demo:true,fields:true,parse:false};
    parse.click();await sleep(4000);
    const body=document.body.innerText||'';
    return {demo:true,fields:true,text,published,parse:true,submit:body.includes('提交报名表'),event:body.includes('参加说明会'),failed:body.includes('解析失败'),overflow:document.documentElement.scrollWidth>innerWidth};
  })()`);
  check("首屏", "固定案例填入虚构原文和发布日期", String(demo?.text || "") === ORIGINAL && demo?.published === "2027-01-01", { text: demo?.text, published: demo?.published });
  check("首屏", "固定案例走真实解析并生成两个事项", demo?.parse && demo?.submit && demo?.event && !demo?.failed, demo);
  await shot(191, "演示解析-1280");

  const saved = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const visible=(e)=>e&&e.getBoundingClientRect().width>0;
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>visible(e)&&(e.textContent||'').trim()===t);
    const save=btn('保存到我的通知');if(!save)return {save:false};save.click();await sleep(900);
    const rows=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    const notice=rows.find(n=>(n.text||'')===${JSON.stringify(ORIGINAL)});
    return {save:true,count:rows.length,items:notice?.analysis?.items?.length||0,source:notice?.analysis?._source||''};
  })()`);
  check("纠正", "演示结果保存到本机并形成两个事项", saved?.save && saved?.count === 1 && saved?.items === 2, saved);

  const edits = [];
  for (const [label, value] of [["名称", "参加修订后的虚构说明会"], ["日期", "2027年1月9日"], ["时间", "18:30"], ["地点", "虚构服务台A202"], ["材料", "报名表、学生证"]]) {
    edits.push(await editField(label, value));
  }
  const corrected = await evaluate(`(async()=>{
    const rows=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    const notice=rows.find(n=>(n.text||'')===${JSON.stringify(ORIGINAL)});
    const item=notice?.analysis?.items?.[0]||{};
    const history=Array.isArray(notice?.history)?notice.history:[];
    return {
      name:item.name,date:item.date,time:item.time,location:item.location,
      materials:(item.materials||[]).map(m=>typeof m==='string'?m:m&&m.name),
      manualFields:item._manualFields||{},
      historyCount:history.length,
      historyFields:history.map(h=>h.changes&&h.changes[0]&&h.changes[0].field),
      sources:history.map(h=>h.source),
      topMatchesBottom:JSON.stringify(notice?.items)===JSON.stringify(notice?.analysis?.items),
      body:document.body.innerText
    };
  })()`);
  check("纠正", "五类字段全部由真实按钮修改成功", edits.every((e) => e?.found && !e?.error) && corrected?.name === "参加修订后的虚构说明会" && corrected?.date === "2027年1月9日" && corrected?.time === "18:30" && corrected?.location === "虚构服务台A202" && corrected?.materials?.join("、") === "报名表、学生证", { edits, corrected });
  check("纠正", "五类字段都留下人工标记和变更记录", ["name", "date", "time", "location", "materials"].every((k) => corrected?.manualFields?.[k] === true) && corrected?.historyCount === 5 && ["name", "date", "time", "location", "materials"].every((k) => corrected?.historyFields?.includes(k)) && corrected?.sources?.every((s) => s === "manual_correction"), corrected);
  check("纠正", "两份事项结构保持同源", corrected?.topMatchesBottom, corrected?.topMatchesBottom);
  await shot(192, "人工纠正-1280");

  const completion = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const visible=(e)=>e&&e.getBoundingClientRect().width>0;
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>visible(e)&&(e.textContent||'').includes(t));
    const complete=btn('标记完成');if(!complete)return {complete:false};complete.click();await sleep(400);
    const dialog=Array.from(document.querySelectorAll('div[role="dialog"]')).find(e=>e.getAttribute('aria-label')==='办理前确认'&&e.getBoundingClientRect().width>0);
    if(!dialog)return {complete:true,confirm:false};
    const boxes=Array.from(dialog.querySelectorAll('input[aria-label^="办理确认项"]'));
    for(const box of boxes){box.click();await sleep(80);}
    const confirm=Array.from(document.querySelectorAll('button')).find(e=>(e.getAttribute('aria-label')||'')==='确认已核对并标记完成'&&e.getBoundingClientRect().width>0);
    if(!confirm||confirm.disabled)return {complete:true,confirm:true,confirmed:false,checked:boxes.length};
    confirm.click();await sleep(700);
    const change=btn('变更记录');if(!change)return {complete:true,confirm:true,confirmed:true,change:false};change.click();await sleep(500);
    const body=document.body.innerText||'';
    return {complete:true,confirm:true,confirmed:true,change:true,checked:boxes.length,manualVisible:body.includes('人工纠正事项')&&body.includes('虚构服务台A202'),beforeAfter:body.includes('变化前')&&body.includes('变化后')};
  })()`);
  check("同步", "人工纠正进入变更记录并展示前后值", completion?.complete && completion?.change && completion?.manualVisible && completion?.beforeAfter, completion);
  await shot(193, "变更记录-1280");

  const archive = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const visible=(e)=>e&&e.getBoundingClientRect().width>0;
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>visible(e)&&(e.textContent||'').includes(t));
    const share=btn('整理成文字');if(!share)return {share:false};share.click();await sleep(400);
    const log=btn('办结核对清单');if(!log)return {share:true,log:false};log.click();await sleep(400);
    const ta=Array.from(document.querySelectorAll('textarea[readonly]')).find(visible);
    return {share:true,log:true,text:ta?.value||''};
  })()`);
  check("同步", "办结清单包含纠正后的时间地点和材料", String(archive?.text || "").includes("事项时间：2027年1月9日 18:30") && String(archive?.text || "").includes("地点：虚构服务台A202") && String(archive?.text || "").includes("材料：报名表、学生证"), archive?.text);
  await shot(194, "办结清单-1280");
  await evaluate(`(async()=>{const wait=(ms)=>new Promise(r=>setTimeout(r,ms));const close=Array.from(document.querySelectorAll('button[aria-label="关闭"]')).find(e=>e.getBoundingClientRect().width>0);if(close)close.click();await wait(200);return true})()`);

  await send("Page.navigate", { url: BASE + "/" });
  await sleep(1500);
  const reloaded = await evaluate(`(async()=>{
    const rows=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    const notice=rows.find(n=>(n.text||'')===${JSON.stringify(ORIGINAL)});
    const item=notice?.analysis?.items?.[0]||{};
    return {count:rows.length,name:item.name,location:item.location,progress:item.progress,completedAt:item.completedAt||'',history:notice?.history?.length||0,topMatchesBottom:JSON.stringify(notice?.items)===JSON.stringify(notice?.analysis?.items)};
  })()`);
  check("同步", "刷新后纠正记录和办结证据完整恢复", reloaded?.count === 1 && reloaded?.name === "参加修订后的虚构说明会" && reloaded?.location === "虚构服务台A202" && reloaded?.progress === "已办理" && Boolean(reloaded?.completedAt) && reloaded?.history === 5 && reloaded?.topMatchesBottom, reloaded);

  const nav = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>e.getBoundingClientRect().width>0&&(e.textContent||'').includes(t));
    const notices=btn('我的通知');if(notices)notices.click();await sleep(500);
    const notice=btn('关于举办校园创新作品说明会的通知');if(notice)notice.click();await sleep(500);
    return {view:Boolean(notices),opened:Boolean(notice)};
  })()`);
  check("窄屏", "刷新后可进入通知详情查看人工修正值", nav?.view && nav?.opened, nav);

  for (const [width, height, seq, tag] of [[375, 812, 195, "375"], [768, 1024, 196, "768"], [1280, 1000, 197, "1280"], [1920, 1080, 198, "1920"]]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    await sleep(500);
    const layout = await evaluate(`(()=>{
      const body=document.body.innerText||'';
      return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,detail:body.includes('虚构服务台A202'),add:Array.from(document.querySelectorAll('button')).some(e=>e.getBoundingClientRect().width>0&&(e.textContent||'').includes('新增通知'))};
    })()`);
    check("窄屏", width + "像素无横向溢出且核心入口可用", layout?.width === width && !layout?.overflow && layout?.detail && layout?.add, layout);
    await shot(seq, tag);
  }

  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
  await sleep(400);
  const beforeEscape = await evaluate("document.body.innerText.includes('参加修订后的虚构说明会')");
  await evaluate(`(async()=>{const wait=(ms)=>new Promise(r=>setTimeout(r,ms));const b=Array.from(document.querySelectorAll('button')).find(e=>e.getBoundingClientRect().width>0&&(e.textContent||'').includes('新增通知'));if(b)b.click();await wait(400);return true})()`);
  await send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  await sleep(500);
  const keyboard = await evaluate(`(()=>{
    const dialog=document.querySelector('div[role="dialog"]');
    const active=document.activeElement;
    return {dialogOpen:Boolean(dialog&&dialog.getBoundingClientRect().width>0),focusRestored:Boolean(active&&(active.textContent||'').includes('新增通知')),noticeStillVisible:document.body.innerText.includes('参加修订后的虚构说明会')};
  })()`);
  check("键盘", "Escape 关闭新增通知弹窗并恢复焦点", !keyboard?.dialogOpen && keyboard?.focusRestored && keyboard?.noticeStillVisible && beforeEscape, keyboard);

  const inlineEscape = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const edit=document.querySelector('button[aria-label="修改事项1名称"]');
    if(!edit)return {edit:false};edit.click();await sleep(250);
    const input=document.querySelector('input[aria-label="事项1名称输入"]');
    if(!input)return {edit:true,input:false};
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,'临时不该保存的名称');
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await sleep(300);
    const rows=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    const notice=rows.find(n=>(n.text||'')===${JSON.stringify(ORIGINAL)});
    return {edit:true,input:true,name:notice?.analysis?.items?.[0]?.name,editorClosed:!document.querySelector('input[aria-label="事项1名称输入"]')};
  })()`);
  check("键盘", "字段编辑 Escape 取消且不写入存储", inlineEscape?.edit && inlineEscape?.input && inlineEscape?.name === "参加修订后的虚构说明会" && inlineEscape?.editorClosed, inlineEscape);
}

try {
  await run();
} catch (error) {
  results.fatal = String(error?.stack || error);
  const pending = STAGES.find((name) => results.stages[name].assertions.length === 0);
  if (pending) check(pending, "验收中断", false, results.fatal);
} finally {
  for (const name of STAGES) {
    const stage = results.stages[name];
    stage.pass = stage.assertions.length > 0 && stage.failed === 0;
  }
  const total = STAGES.reduce((n, name) => n + results.stages[name].assertions.length, 0);
  const failed = STAGES.reduce((n, name) => n + results.stages[name].failed, 0);
  results.total = total;
  results.failed = failed;
  results.failedStages = STAGES.filter((name) => !results.stages[name].pass);
  mkdirSync(dirname(RESULT_FILE), { recursive: true });
  writeFileSync(RESULT_FILE, JSON.stringify(results, null, 2));
  console.log("CORRECTION_UI_RESULTS=" + JSON.stringify({ total, failed, failedStages: results.failedStages, fatal: results.fatal }));
  if (ws) ws.close();
  proc.kill();
  process.exit(failed || results.fatal ? 1 : 0);
}
