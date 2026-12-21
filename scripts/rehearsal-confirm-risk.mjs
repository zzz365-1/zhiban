/**
 * 办理前确认与高风险提示真实浏览器验收。
 * 全部输入均为虚构内容，不读取真实群通知。
 */
import { spawn } from "node:child_process";
import { writeFileSync, existsSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.CR_BASE || "http://127.0.0.1:3000";
const PORT = Number(process.env.CR_CDP_PORT || 9395);
const RESULT_FILE = process.env.CR_RESULT || join(ROOT, "tmp", "confirm-risk-results.json");
const DEMO = "关于举办校园创新作品说明会的通知\n请感兴趣的同学于2027年1月8日17:00前将报名表交至创新服务中心A201。说明会定于2027年1月10日14:00在创新楼报告厅举行，请参加同学携带学生证。";
const RISKY = "关于校园创新作品说明会的通知\n请感兴趣的同学于2027年1月12日前将报名表交至创新服务中心A201。集合地点待定，具体时间另行通知，以老师通知为准。如需缴费请看群文件链接，报名从速。";
const STAGES = ["风险提示", "办理确认", "工作台", "窄屏"];
const results = { base: BASE, fictional: true, stages: {}, screenshots: [], fatal: "" };
for (const name of STAGES) results.stages[name] = { assertions: [], failed: 0 };

const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find((p) => existsSync(p));
if (!EDGE) throw new Error("本机没有 Edge，不能冒充浏览器验收");
const profile = mkdtempSync(join(tmpdir(), "zhiban-confirm-risk-edge"));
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
async function pressEscape() {
  await send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
}
async function shot(seq, tag) {
  const file = join(ROOT, "docs", "screens", "2026-12-21-" + seq + "-confirm-risk-" + tag + ".png");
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
async function confirmAll(expressionLabel) {
  return evaluate(`(async()=>{
    const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
    const dialog=Array.from(document.querySelectorAll('div[role="dialog"]')).find(e=>e.getAttribute('aria-label')==='办理前确认'&&e.getBoundingClientRect().width>0);
    if(!dialog)return {stage:${JSON.stringify(expressionLabel)},dialog:false};
    const confirm=()=>Array.from(document.querySelectorAll('button')).find(e=>(e.getAttribute('aria-label')||'')==='确认已核对并标记完成'&&e.getBoundingClientRect().width>0);
    const disabledBefore=confirm()?.disabled===true;
    const boxes=Array.from(dialog.querySelectorAll('input[aria-label^="办理确认项"]'));
    for(const box of boxes){box.click();await wait(80);}
    const enabledAfter=confirm()?.disabled===false;
    if(confirm())confirm().click();
    await wait(800);
    return {stage:${JSON.stringify(expressionLabel)},dialog:true,disabledBefore,enabledAfter,checked:boxes.length};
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
  await sleep(1000);
  await evaluate("(()=>{localStorage.clear();return true})()");
  await send("Page.navigate", { url: BASE + "/welcome" });
  await sleep(1400);

  const entered = await evaluate(`(async()=>{
    const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>e.getBoundingClientRect().width>0&&(e.textContent||'').includes(t));
    const enter=btn('进入工作台');if(!enter)return false;enter.click();await wait(1000);return true;
  })()`);
  if (!entered) throw new Error("无法进入工作台");

  const demo = await evaluate(`(async()=>{
    const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>e.getBoundingClientRect().width>0&&(e.textContent||'').includes(t));
    const demo=btn('载入演示案例');if(!demo)return {demo:false};demo.click();await wait(400);
    const parse=btn('开始解析');if(!parse)return {demo:true,parse:false};parse.click();await wait(3500);
    const save=btn('保存到我的通知');if(!save)return {demo:true,parse:true,save:false};save.click();await wait(900);
    const rows=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    return {demo:true,parse:true,save:true,count:rows.length,text:rows[0]?.text||''};
  })()`);
  check("办理确认", "固定演示案例完成解析并保存", demo?.demo && demo?.parse && demo?.save && demo?.count === 1 && demo?.text === DEMO, demo);

  const beforeCancel = await evaluate(`(async()=>{
    const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>e.getBoundingClientRect().width>0&&(e.textContent||'').includes(t));
    const complete=btn('标记完成');if(!complete)return {complete:false};complete.click();await wait(400);
    const dialog=Array.from(document.querySelectorAll('div[role="dialog"]')).find(e=>e.getAttribute('aria-label')==='办理前确认'&&e.getBoundingClientRect().width>0);
    const confirm=Array.from(document.querySelectorAll('button')).find(e=>(e.getAttribute('aria-label')||'')==='确认已核对并标记完成'&&e.getBoundingClientRect().width>0);
    return {complete:true,dialog:Boolean(dialog),disabled:confirm?.disabled===true,body:dialog?.innerText||''};
  })()`);
  check("办理确认", "点击完成先出现三项确认且按钮禁用", beforeCancel?.complete && beforeCancel?.dialog && beforeCancel?.disabled && beforeCancel?.body?.includes("不会替我报名"), beforeCancel);
  await shot(200, "办理前确认-1280");

  await pressEscape();
  await sleep(500);
  const afterEscape = await evaluate(`(()=>{
    const rows=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    const item=rows[0]?.analysis?.items?.[0]||{};
    return {dialog:Boolean(document.querySelector('div[role="dialog"][aria-label="办理前确认"]')),progress:item.progress||'',completedAt:item.completedAt||''};
  })()`);
  check("办理确认", "Escape 关闭确认卡且不写入办结证据", !afterEscape?.dialog && afterEscape?.progress === "待办理" && !afterEscape?.completedAt, afterEscape);

  await evaluate(`(async()=>{
    const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
    const btn=Array.from(document.querySelectorAll('button')).find(e=>e.getBoundingClientRect().width>0&&(e.textContent||'').includes('标记完成'));
    if(btn)btn.click();
    await wait(400);
    return true;
  })()`);
  const confirmed = await confirmAll("详情入口");
  const detailStored = await evaluate(`(()=>{
    const rows=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    const item=rows[0]?.analysis?.items?.[0]||{};
    return {progress:item.progress,completedAt:item.completedAt||'',evidence:item.completedEvidence||'',topMatchesBottom:JSON.stringify(rows[0]?.items)===JSON.stringify(rows[0]?.analysis?.items)};
  })()`);
  check("办理确认", "三项确认后写入完成时间和原文依据", confirmed?.dialog && confirmed?.disabledBefore && confirmed?.enabledAfter && confirmed?.checked === 3 && detailStored?.progress === "已办理" && Boolean(detailStored?.completedAt) && String(detailStored?.evidence || "").includes("2027年1月8日") && detailStored?.topMatchesBottom, { confirmed, detailStored });

  const risky = await evaluate(`(async()=>{
    const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
    const visible=(e)=>e&&e.getBoundingClientRect().width>0;
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>visible(e)&&(e.textContent||'').includes(t));
    const add=btn('新增通知');if(!add)return {add:false};add.click();await wait(400);
    const date=document.querySelector('#notice-publish-date');
    const ta=Array.from(document.querySelectorAll('textarea')).find(visible);
    if(!date||!ta)return {add:true,fields:false};
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(date,'2027-01-01');
    date.dispatchEvent(new Event('input',{bubbles:true}));
    Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set.call(ta,${JSON.stringify(RISKY)});
    ta.dispatchEvent(new Event('input',{bubbles:true}));await wait(300);
    const parse=btn('开始解析');if(!parse)return {add:true,fields:true,parse:false};parse.click();await wait(3500);
    const section=Array.from(document.querySelectorAll('section')).find(e=>visible(e)&&(e.textContent||'').includes('建议重点核对'));
    const body=section?.innerText||'';
    const locate=Array.from(section?.querySelectorAll('button')||[]).find(e=>(e.getAttribute('aria-label')||'')==='定位风险依据1');
    let selected='';
    if(locate){locate.click();await wait(300);const text=document.querySelector('#notice-text');selected=text?text.value.slice(text.selectionStart,text.selectionEnd):'';}
    return {add:true,fields:true,parse:true,section:Boolean(section),labels:['安排待定','另行通知','以老师通知为准','涉及缴费','含链接','含群文件','报名从速'].every(x=>body.includes(x)),boundary:body.includes('以官方原渠道为准'),selected,overflow:document.documentElement.scrollWidth>innerWidth};
  })()`);
  check("风险提示", "高风险通知显示七类提醒和边界说明", risky?.parse && risky?.section && risky?.labels && risky?.boundary && !risky?.overflow, risky);
  check("风险提示", "点击提醒回到真实原文片段", String(risky?.selected || "").includes("待定"), risky?.selected);
  await shot(201, "高风险提示-1280");

  const savedRisky = await evaluate(`(async()=>{
    const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>e.getBoundingClientRect().width>0&&(e.textContent||'').trim()===t);
    const save=btn('保存到我的通知');if(!save)return {save:false};save.click();await wait(900);
    const rows=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    return {save:true,count:rows.length,hasRisky:rows.some(n=>(n.text||'')===${JSON.stringify(RISKY)})};
  })()`);
  check("风险提示", "高风险提示不阻断正常保存", savedRisky?.save && savedRisky?.count === 2 && savedRisky?.hasRisky, savedRisky);

  const workbench = await evaluate(`(async()=>{
    const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>e.getBoundingClientRect().width>0&&(e.textContent||'').includes(t));
    const wb=btn('工作台');if(!wb)return {workbench:false};wb.click();await wait(600);
    const rowsBefore=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    const doneBefore=rowsBefore.reduce((n,notice)=>n+((notice.analysis?.items)||[]).filter(i=>i.progress==='已办理'&&i.completedAt).length,0);
    const complete=btn('标为已办理');if(!complete)return {workbench:true,complete:false};complete.click();await wait(400);
    const dialog=Array.from(document.querySelectorAll('div[role="dialog"]')).find(e=>e.getAttribute('aria-label')==='办理前确认'&&e.getBoundingClientRect().width>0);
    return {workbench:true,complete:true,dialog:Boolean(dialog),doneBefore};
  })()`);
  check("工作台", "工作台办结入口同样先弹确认卡", workbench?.workbench && workbench?.complete && workbench?.dialog, workbench);

  const workbenchConfirm = await confirmAll("工作台入口");
  const workbenchStored = await evaluate(`(()=>{
    const rows=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    const doneAfter=rows.reduce((n,notice)=>n+((notice.analysis?.items)||[]).filter(i=>i.progress==='已办理'&&i.completedAt).length,0);
    return {doneAfter};
  })()`);
  check("工作台", "工作台确认后事项写入办结证据", workbenchConfirm?.dialog && workbenchConfirm?.checked === 3 && workbenchStored?.doneAfter === workbench?.doneBefore + 1, { workbenchConfirm, workbenchStored, doneBefore: workbench?.doneBefore });
  await shot(202, "工作台确认-1280");

  await evaluate(`(async()=>{const wait=(ms)=>new Promise(r=>setTimeout(r,ms));const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>e.getBoundingClientRect().width>0&&(e.textContent||'').includes(t));const notices=btn('我的通知');if(notices)notices.click();await wait(400);const target=btn('关于校园创新作品说明会的通知');if(target)target.click();await wait(400);return true})()`);

  for (const [width, height, seq, tag] of [[375, 812, 203, "375"], [768, 1024, 204, "768"]]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    await sleep(500);
    const layout = await evaluate(`(()=>{
      const body=document.body.innerText||'';
      return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,risk:body.includes('建议重点核对'),boundary:body.includes('以官方原渠道为准')};
    })()`);
    check("窄屏", width + "像素风险提示可见且无横向溢出", layout?.width === width && !layout?.overflow && layout?.risk && layout?.boundary, layout);
    await shot(seq, tag);
  }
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
  console.log("CONFIRM_RISK_RESULTS=" + JSON.stringify({ total, failed, failedStages: results.failedStages, fatal: results.fatal }));
  if (ws) ws.close();
  proc.kill();
  process.exit(failed || results.fatal ? 1 : 0);
}
