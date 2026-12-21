/**
 * 欢迎页与五步演示教程真实浏览器验收。
 * 全部输入为固定虚构案例，不读取真实通知。
 */
import { spawn } from "node:child_process";
import { writeFileSync, existsSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.ONB_BASE || "http://127.0.0.1:3000";
const PORT = Number(process.env.ONB_CDP_PORT || 9397);
const RESULT_FILE = process.env.ONB_RESULT || join(ROOT, "tmp", "onboarding-results.json");
const DEMO = "关于举办校园创新作品说明会的通知\n请感兴趣的同学于2027年1月8日17:00前将报名表交至创新服务中心A201。说明会定于2027年1月10日14:00在创新楼报告厅举行，请参加同学携带学生证。";
const STAGES = ["欢迎页", "教程", "演示入口", "窄屏"];
const results = { base: BASE, fictional: true, stages: {}, screenshots: [], fatal: "" };
for (const name of STAGES) results.stages[name] = { assertions: [], failed: 0 };

const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find((p) => existsSync(p));
if (!EDGE) throw new Error("本机没有 Edge，不能冒充浏览器验收");
const profile = mkdtempSync(join(tmpdir(), "zhiban-onboarding-edge"));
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
  const file = join(ROOT, "docs", "screens", "2026-12-21-" + seq + "-onboarding-" + tag + ".png");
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

  const welcome = await evaluate(`(()=>{
    const h1=document.querySelector('h1');
    const main=document.querySelector('main');
    const buttons=Array.from(document.querySelectorAll('button')).filter(e=>e.getBoundingClientRect().width>0);
    const primary=buttons.filter(e=>getComputedStyle(e).backgroundColor==='rgb(22, 119, 255)');
    const stepList=document.querySelector('ol[aria-label="五步主链"]');
    return {
      title:h1?.textContent||'',
      gradient:main?getComputedStyle(main).backgroundImage!=='none':true,
      primaryCount:primary.length,
      primaryText:primary[0]?.textContent||'',
      tutorial:buttons.some(e=>(e.getAttribute('aria-label')||'')==='查看演示教程'),
      steps:stepList?stepList.querySelectorAll('li').length:0,
      previewCards:document.querySelectorAll('article').length,
      boundary:document.body.innerText.includes('不代表学校或外部平台已受理'),
      overflow:document.documentElement.scrollWidth>innerWidth
    };
  })()`);
  check("欢迎页", "主标题与唯一主按钮清晰", welcome?.title === "把校园通知变成能核对的办理路线" && welcome?.primaryCount === 1 && welcome?.primaryText === "进入工作台", welcome);
  check("欢迎页", "教程入口五步主链和边界可见", welcome?.tutorial && welcome?.steps === 5 && welcome?.boundary && welcome?.previewCards === 2, welcome);
  check("欢迎页", "无渐变且1280无横向溢出", !welcome?.gradient && !welcome?.overflow, welcome);
  await shot(205, "欢迎页-1280");

  const guideOpen = await evaluate(`(async()=>{
    const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
    const btn=Array.from(document.querySelectorAll('button')).find(e=>(e.getAttribute('aria-label')||'')==='查看演示教程'&&e.getBoundingClientRect().width>0);
    if(!btn)return {open:false};btn.click();await wait(400);
    const dialog=document.querySelector('div[role="dialog"][aria-label="上手演示"]');
    const body=dialog?.innerText||'';
    return {open:Boolean(dialog),title:body.includes('导入一条通知'),progress:body.includes('1 / 5'),prevDisabled:Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').trim()==='上一步')?.disabled===true};
  })()`);
  check("教程", "教程第一步进度和上一步禁用状态正确", guideOpen?.open && guideOpen?.title && guideOpen?.progress && guideOpen?.prevDisabled, guideOpen);
  await shot(206, "教程第一步-1280");

  const stepped = await evaluate(`(async()=>{
    const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
    const next=Array.from(document.querySelectorAll('button')).find(e=>(e.getAttribute('aria-label')||'')==='下一步演示'&&e.getBoundingClientRect().width>0);
    if(next)next.click();await wait(250);
    const dot=Array.from(document.querySelectorAll('button')).find(e=>(e.getAttribute('aria-label')||'')==='演示步骤5'&&e.getBoundingClientRect().width>0);
    if(dot)dot.click();await wait(300);
    const body=document.querySelector('div[role="dialog"][aria-label="上手演示"]')?.innerText||'';
    const finish=Array.from(document.querySelectorAll('button')).find(e=>(e.getAttribute('aria-label')||'')==='完成演示教程'&&e.getBoundingClientRect().width>0);
    return {next:Boolean(next),dot:Boolean(dot),last:body.includes('归档与边界'),progress:body.includes('5 / 5'),finish:Boolean(finish)};
  })()`);
  check("教程", "下一步与进度点可导航到第五步", stepped?.next && stepped?.dot && stepped?.last && stepped?.progress && stepped?.finish, stepped);

  await pressEscape();
  await sleep(400);
  const escaped = await evaluate(`(()=>({dialog:Boolean(document.querySelector('div[role="dialog"][aria-label="上手演示"]'))}))()`);
  check("教程", "Escape 关闭教程弹窗", !escaped?.dialog, escaped);

  const finish = await evaluate(`(async()=>{
    const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
    const open=Array.from(document.querySelectorAll('button')).find(e=>(e.getAttribute('aria-label')||'')==='查看演示教程'&&e.getBoundingClientRect().width>0);
    if(open)open.click();await wait(300);
    const dot=Array.from(document.querySelectorAll('button')).find(e=>(e.getAttribute('aria-label')||'')==='演示步骤5'&&e.getBoundingClientRect().width>0);
    if(dot)dot.click();await wait(250);
    const finish=Array.from(document.querySelectorAll('button')).find(e=>(e.getAttribute('aria-label')||'')==='完成演示教程'&&e.getBoundingClientRect().width>0);
    if(!finish)return {finish:false};finish.click();await wait(1400);
    const dialog=Array.from(document.querySelectorAll('div[role="dialog"]')).find(e=>e.getBoundingClientRect().width>0);
    const ta=Array.from(document.querySelectorAll('textarea')).find(e=>e.getBoundingClientRect().width>0);
    const date=document.querySelector('#notice-publish-date');
    return {finish:true,url:location.pathname,dialog:Boolean(dialog),text:ta?.value||'',published:date?.value||''};
  })()`);
  check("演示入口", "完成教程进入工作台并打开真实解析入口", finish?.finish && finish?.url === "/" && finish?.dialog, finish);
  check("演示入口", "演示案例只填虚构原文不注入结果", finish?.text === DEMO && finish?.published === "2027-01-01", { text: finish?.text, published: finish?.published });

  const parsed = await evaluate(`(async()=>{
    const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
    const btn=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('开始解析')&&e.getBoundingClientRect().width>0);
    if(!btn)return {parse:false};btn.click();await wait(3500);
    const body=document.body.innerText||'';
    return {parse:true,submit:body.includes('提交报名表'),event:body.includes('参加说明会'),failed:body.includes('解析失败'),overflow:document.documentElement.scrollWidth>innerWidth};
  })()`);
  check("演示入口", "演示案例通过真实解析生成两个事项", parsed?.parse && parsed?.submit && parsed?.event && !parsed?.failed && !parsed?.overflow, parsed);

  const workbenchGuide = await evaluate(`(async()=>{
    const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
    const btn=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').trim()==='新手教程'&&e.getBoundingClientRect().width>0);
    if(!btn)return {button:false};btn.click();await wait(400);
    return {button:true,dialog:Boolean(document.querySelector('div[role="dialog"][aria-label="上手演示"]'))};
  })()`);
  check("演示入口", "工作台可再次打开新手教程", workbenchGuide?.button && workbenchGuide?.dialog, workbenchGuide);

  for (const [width, height, seq, tag] of [[375, 812, 207, "375"], [768, 1024, 208, "768"], [1280, 1000, 209, "1280"], [1920, 1080, 210, "1920"]]) {
    await evaluate("(()=>{localStorage.clear();return true})()");
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: BASE + "/welcome" });
    await sleep(1000);
    const layout = await evaluate(`(()=>{
      const h1=document.querySelector('h1')?.textContent||'';
      return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,title:h1.includes('办理路线'),tutorial:Array.from(document.querySelectorAll('button')).some(e=>(e.getAttribute('aria-label')||'')==='查看演示教程'&&e.getBoundingClientRect().width>0)};
    })()`);
    check("窄屏", width + "像素欢迎页无横向溢出且入口可见", layout?.width === width && !layout?.overflow && layout?.title && layout?.tutorial, layout);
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
  console.log("ONBOARDING_RESULTS=" + JSON.stringify({ total, failed, failedStages: results.failedStages, fatal: results.fatal }));
  if (ws) ws.close();
  proc.kill();
  process.exit(failed || results.fatal ? 1 : 0);
}
