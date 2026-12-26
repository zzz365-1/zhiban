/**
 * D7 真实浏览器技术彩排。
 *
 * 前置：先在 3003 端口启动生产服务，或设置 D7_BASE。
 * 运行：node scripts/rehearsal-d7.mjs
 * 只使用虚构通知，通过真实按钮完成主链，不注入通知数据。
 */
import { spawn } from "node:child_process";
import { writeFileSync, existsSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.D7_BASE || "http://localhost:3003";
const PORT = Number(process.env.D7_CDP_PORT || 9377);
const RESULT_FILE = process.env.D7_RESULT || join(ROOT, "tmp", "d7-rehearsal-results.json");
const SCREEN_PREFIX = process.env.D7_SCREEN_PREFIX || "2026-12-16";
const SCREEN_TAG = process.env.D7_SCREEN_TAG || "d7";
const ORIGINAL = "关于举办校园创新作品说明会的通知\n请感兴趣的同学于2027年1月8日17:00前将报名表交至创新服务中心A201。说明会定于2027年1月10日14:00在创新楼报告厅举行，请参加同学携带学生证。";
const PATCH = "关于校园创新作品说明会的补充通知\n原定2027年1月10日的说明会调整至2027年1月12日15:00，地点改为创新楼B302，其余安排不变。";
const STAGES = ["导入", "核对", "办理", "改期", "归档"];
const results = { base: BASE, fictional: true, stages: {}, screenshots: [], fatal: "" };
for (const name of STAGES) results.stages[name] = { assertions: [], failed: 0 };

const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find((p) => existsSync(p));
if (!EDGE) throw new Error("本机没找到 Edge，不能假装完成浏览器彩排");

const profile = mkdtempSync(join(tmpdir(), "zhiban-d7-edge"));
const proc = spawn(EDGE, [
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  "--remote-debugging-port=" + PORT,
  "--user-data-dir=" + profile,
  BASE + "/welcome",
]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(fn, ms) {
  const end = Date.now() + ms;
  for (;;) {
    try {
      const value = await fn();
      if (value) return value;
    } catch {}
    if (Date.now() > end) return null;
    await sleep(300);
  }
}

let ws;
let completedAt = "";
function check(stage, label, condition, actual) {
  const row = { label, pass: Boolean(condition), actual: actual === undefined ? null : actual };
  results.stages[stage].assertions.push(row);
  if (!row.pass) results.stages[stage].failed += 1;
}
async function evaluate(expression) {
  const response = await send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  const exception = response.result?.exceptionDetails;
  if (exception) {
    throw new Error(exception.exception?.description || exception.text || "页面脚本执行失败");
  }
  return response.result?.result?.value;
}
async function shot(seq, tag) {
  const file = join(ROOT, "docs", "screens", SCREEN_PREFIX + "-" + seq + "-" + SCREEN_TAG + "-" + tag + ".png");
  const response = await send("Page.captureScreenshot", { format: "png" });
  if (!response.result?.data) throw new Error("截图失败 " + tag);
  writeFileSync(file, Buffer.from(response.result.data, "base64"));
  results.screenshots.push(file);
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

async function run() {
  const target = await waitFor(async () => {
    const response = await fetch("http://127.0.0.1:" + PORT + "/json/list");
    return (await response.json()).find((item) => item.type === "page" && item.webSocketDebuggerUrl);
  }, 25000);
  if (!target) throw new Error("没连上彩排页面，请确认生产服务已启动");
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && send.pending.has(message.id)) {
      send.pending.get(message.id)(message);
      send.pending.delete(message.id);
    }
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(1800);
  await evaluate("(()=>{localStorage.clear();return true})()");
  await send("Page.navigate", { url: BASE + "/welcome" });
  await sleep(1800);

  const imported = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const visible=(e)=>e&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;
    const btn=(t,exact=false)=>Array.from(document.querySelectorAll('button')).find(e=>visible(e)&&(exact?(e.textContent||'').trim()===t:(e.textContent||'').includes(t)));
    const enter=btn('进入工作台');if(!enter)return {entered:false};enter.click();await sleep(1200);
    const add=btn('新增通知');if(!add)return {entered:true,opened:false};add.click();await sleep(500);
    const date=document.querySelector('#notice-publish-date');
    const ta=Array.from(document.querySelectorAll('textarea')).find(visible);
    if(!date||!ta)return {entered:true,opened:true,fields:false};
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(date,'2027-01-01');
    date.dispatchEvent(new Event('input',{bubbles:true}));
    Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set.call(ta,${JSON.stringify(ORIGINAL)});
    ta.dispatchEvent(new Event('input',{bubbles:true}));await sleep(400);
    const parse=btn('开始解析');if(!parse||parse.disabled)return {entered:true,opened:true,fields:true,parse:false};
    parse.click();await sleep(4000);
    const body=document.body.innerText||'';
    return {entered:true,opened:true,fields:true,parse:true,submit:body.includes('提交报名表'),event:body.includes('参加说明会'),failed:body.includes('解析失败'),source:body.includes('当前为本地规则模式')&&body.includes('未配密钥')&&!body.includes('模型调用失败')};
  })()`);
  check("导入", "进入工作台并打开新增通知", imported?.entered && imported?.opened && imported?.fields, imported);
  check("导入", "虚构原通知通过真实按钮完成解析", imported?.parse && imported?.submit && imported?.event && !imported?.failed, imported);
  check("导入", "无密钥本地规则来源可见", imported?.source, imported?.source);

  const checked = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const body=document.body.innerText||'';
    const span=Array.from(document.querySelectorAll('span[title="跳转到原文"]')).find(e=>(e.textContent||'').includes('2027年1月8日'));
    let selected='';
    if(span){span.click();await sleep(300);const ta=document.querySelector('#notice-text');selected=ta?ta.value.slice(ta.selectionStart,ta.selectionEnd):'';}
    return {
      deadline:body.includes('2027年1月8日')&&body.includes('17:00'),
      event:body.includes('2027年1月10日')&&body.includes('14:00'),
      locations:body.includes('创新服务中心A201')&&body.includes('创新楼报告厅'),
      material:body.includes('报名表'),
      draftTitle:body.includes('关于举办校园创新作品说明会的通知')&&!body.includes('未命名通知'),
      selected,
      boundary:body.includes('实际结果以官方原渠道为准'),
      overflow:document.documentElement.scrollWidth>innerWidth
    };
  })()`);
  check("核对", "两个事项的时间地点和材料完整上屏", checked?.deadline && checked?.event && checked?.locations && checked?.material, checked);
  check("核对", "字段点击回到真实原文依据", String(checked?.selected || "").includes("2027年1月8日"), checked?.selected);
  check("核对", "本地降级草稿使用原文标题而不是未命名通知", checked?.draftTitle, checked?.draftTitle);
  check("核对", "主链边界可见且1280无横向溢出", checked?.boundary && !checked?.overflow, checked);
  await shot(180, "导入核对-1280");

  const handled = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const btn=(t,exact=false)=>Array.from(document.querySelectorAll('button')).find(e=>(exact?(e.textContent||'').trim()===t:(e.textContent||'').includes(t))&&e.getBoundingClientRect().width>0);
    const save=btn('保存到我的通知',true);if(!save)return {save:false};save.click();await sleep(900);
    const material=Array.from(document.querySelectorAll('input[type="checkbox"]')).find(e=>e.getBoundingClientRect().width>0);
    if(material)material.click();await sleep(300);
    const complete=btn('标记完成');if(!complete)return {save:true,complete:false};complete.click();await sleep(500);
    const dialog=Array.from(document.querySelectorAll('div[role="dialog"]')).find(e=>e.getAttribute('aria-label')==='办理前确认'&&e.getBoundingClientRect().width>0);
    if(!dialog)return {save:true,complete:true,confirmShown:false};
    const confirmBtn=()=>Array.from(document.querySelectorAll('button')).find(e=>(e.getAttribute('aria-label')||'')==='确认已核对并标记完成'&&e.getBoundingClientRect().width>0);
    const disabledBefore=confirmBtn()?.disabled===true;
    const boxes=Array.from(dialog.querySelectorAll('input[aria-label^="办理确认项"]'));
    for(const box of boxes){box.click();await sleep(80);}
    const enabledAfter=confirmBtn()?.disabled===false;
    confirmBtn()?.click();await sleep(900);
    const rows=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    const notice=rows.find(n=>(n.text||'')===${JSON.stringify(ORIGINAL)});
    const items=notice?.analysis?.items||[];
    return {
      save:true,complete:true,confirmShown:true,disabledBefore,checkedCount:boxes.length,enabledAfter,
      count:rows.length,itemCount:items.length,
      progress:items[0]?.progress,completedAt:items[0]?.completedAt||'',evidence:items[0]?.completedEvidence||'',
      otherProgress:items[1]?.progress,materialReady:items[0]?.materials?.[0]?.ready,
      quote:items[0]?.evidence?.quote||'',source:notice?.analysis?._source||'',topMatchesBottom:JSON.stringify(notice?.items)===JSON.stringify(items)
    };
  })()`);
  completedAt = handled?.completedAt || "";
  check("办理", "保存后形成两个本机事项", handled?.save && handled?.count === 1 && handled?.itemCount === 2, handled);
  check("办理", "办理前确认三项齐全才可写入", handled?.confirmShown && handled?.disabledBefore && handled?.checkedCount === 3 && handled?.enabledAfter, handled);
  check("办理", "材料勾选和办结状态写入两份事项结构", handled?.materialReady && handled?.progress === "已办理" && handled?.topMatchesBottom, handled);
  check("办理", "完成时间和真实原文依据齐全", Boolean(completedAt) && String(handled?.evidence || "").includes("2027年1月8日") && String(handled?.quote || "").includes("报名表"), handled);
  check("办理", "另一事项未被代为办结", handled?.otherProgress === "待办理", handled?.otherProgress);
  check("办理", "实际保存来源为本地规则或本地降级", handled?.source === "rule" || handled?.source === "rule_fallback", handled?.source);
  await shot(181, "本机办结-1280");

  const linked = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const visible=(e)=>e&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;
    const btn=(t,exact=false)=>Array.from(document.querySelectorAll('button')).find(e=>visible(e)&&(exact?(e.textContent||'').trim()===t:(e.textContent||'').includes(t)));
    const add=btn('新增通知');if(!add)return {opened:false};add.click();await sleep(400);
    const ta=Array.from(document.querySelectorAll('textarea')).find(visible);if(!ta)return {opened:true,filled:false};
    Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set.call(ta,${JSON.stringify(PATCH)});
    ta.dispatchEvent(new Event('input',{bubbles:true}));await sleep(300);
    const parse=btn('开始解析');if(!parse)return {opened:true,filled:true,parse:false};parse.click();await sleep(800);
    const dialogs=Array.from(document.querySelectorAll('div.fixed.inset-0')).filter(visible);
    const dialog=dialogs[dialogs.length-1];
    const original=Array.from(dialog?.querySelectorAll('button')||[]).find(e=>(e.textContent||'').includes('关于举办校园创新作品说明会的通知'));
    if(!original)return {opened:true,filled:true,parse:true,link:false};
    original.click();await sleep(500);
    const label=Array.from(dialog?.querySelectorAll('label')||[]).find(e=>visible(e)&&(e.textContent||'').includes('参加说明会'));
    const checkbox=label?.querySelector('input[type="checkbox"]');if(checkbox)checkbox.click();await sleep(300);
    const next=Array.from(dialog?.querySelectorAll('button')||[]).find(e=>(e.textContent||'').trim()==='下一步');
    if(!next||next.disabled)return {opened:true,filled:true,parse:true,link:true,pick:false,labels:Array.from(dialog?.querySelectorAll('label')||[]).filter(visible).map(e=>e.textContent)};
    next.click();await sleep(600);
    const body=document.body.innerText||'';
    return {opened:true,filled:true,parse:true,link:true,pick:true,review:body.includes('确认补充通知的变更'),before:body.includes('1月10日'),after:body.includes('1月12日')&&body.includes('15:00')&&body.includes('创新楼B302'),quote:body.includes('原定2027年1月10日')};
  })()`);
  check("改期", "补充通知由用户关联原通知和受影响事项", linked?.parse && linked?.link && linked?.pick && linked?.review, linked);
  check("改期", "前后日期时间地点和补充原句进入核对视图", linked?.before && linked?.after && linked?.quote, linked);
  await shot(182, "改期对比-1280");

  const patched = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').trim()===t&&e.getBoundingClientRect().width>0);
    const dialogs=Array.from(document.querySelectorAll('div.fixed.inset-0')).filter(e=>e.getBoundingClientRect().width>0);
    const dialog=dialogs[dialogs.length-1];
    const confirm=Array.from(dialog?.querySelectorAll('button')||[]).find(e=>(e.textContent||'').trim()==='确认更新');
    if(!confirm||confirm.disabled)return {confirm:false};confirm.click();await sleep(1200);
    const rows=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    const notice=rows.find(n=>(n.text||'')===${JSON.stringify(ORIGINAL)});
    const items=notice?.analysis?.items||[];
    const body=document.body.innerText||'';
    return {
      confirm:true,date:items[1]?.date,time:items[1]?.time,location:items[1]?.location,
      history:notice?.history?.length||0,firstProgress:items[0]?.progress,firstCompletedAt:items[0]?.completedAt||'',
      firstEvidence:items[0]?.completedEvidence||'',success:body.includes('更新成功'),
      changeView:body.includes('变更记录')&&body.includes('变化前')&&body.includes('变化后'),
      unchangedFirstDate:items[0]?.date
    };
  })()`);
  check("改期", "确认后仅目标事项改期并生成变更历史", patched?.confirm && patched?.date === "1月12日" && patched?.time === "15:00" && patched?.location === "创新楼B302" && patched?.history === 1 && patched?.unchangedFirstDate === "2027年1月8日", patched);
  check("改期", "改期保留既有办结证据且成功页可见", patched?.firstProgress === "已办理" && patched?.firstCompletedAt === completedAt && patched?.firstEvidence === handled?.evidence && patched?.success && patched?.changeView, patched);
  await shot(183, "变更历史-1280");

  const archived = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const btn=(t,exact=false)=>Array.from(document.querySelectorAll('button')).find(e=>(exact?(e.textContent||'').trim()===t:(e.textContent||'').includes(t))&&e.getBoundingClientRect().width>0);
    const share=btn('整理成文字');if(!share)return {share:false};share.click();await sleep(400);
    const log=btn('办结核对清单');if(!log)return {share:true,log:false};log.click();await sleep(400);
    const dialogs=Array.from(document.querySelectorAll('div.fixed.inset-0')).filter(e=>e.getBoundingClientRect().width>0);
    const dialog=dialogs[dialogs.length-1];
    const ta=dialog?.querySelector('textarea[readonly]');
    return {share:true,log:true,text:ta?.value||'',overflow:document.documentElement.scrollWidth>innerWidth};
  })()`);
  check("归档", "办结核对清单包含事项标题完成时间和依据", archived?.share && archived?.log && String(archived?.text || "").includes("提交报名表") && String(archived?.text || "").includes("关于举办校园创新作品说明会的通知") && String(archived?.text || "").includes("完成于") && String(archived?.text || "").includes("2027年1月8日"), archived);
  check("归档", "未办结事项不会混入办结核对清单", !String(archived?.text || "").includes("参加说明会｜") && !archived?.overflow, archived?.text);
  await shot(184, "办结核对清单-1280");

  await evaluate(`(async()=>{const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));const dialogs=Array.from(document.querySelectorAll('div.fixed.inset-0')).filter(e=>e.getBoundingClientRect().width>0);const dialog=dialogs[dialogs.length-1];const close=dialog?.querySelector('button[aria-label="关闭"]');if(close)close.click();await sleep(300);return true})()`);
  await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(1800);
  const reloaded = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const rows=JSON.parse(localStorage.getItem('zhiban.notices.v1')||'[]');
    const notice=rows.find(n=>(n.text||'')===${JSON.stringify(ORIGINAL)});
    const items=notice?.analysis?.items||[];
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes(t)&&e.getBoundingClientRect().width>0);
    const change=btn('变更记录');if(change)change.click();await sleep(600);
    const body=document.body.innerText||'';
    return {count:rows.length,completedAt:items[0]?.completedAt||'',evidence:items[0]?.completedEvidence||'',date:items[1]?.date,time:items[1]?.time,location:items[1]?.location,history:notice?.history?.length||0,changeVisible:body.includes('变化前')&&body.includes('1月12日')&&body.includes('创新楼B302'),overflow:document.documentElement.scrollWidth>innerWidth,width:innerWidth};
  })()`);
  check("归档", "刷新后办结证据和改期历史完整恢复", reloaded?.count === 1 && reloaded?.completedAt === completedAt && reloaded?.evidence === handled?.evidence && reloaded?.date === "1月12日" && reloaded?.time === "15:00" && reloaded?.location === "创新楼B302" && reloaded?.history === 1 && reloaded?.changeVisible, reloaded);
  check("归档", "1920刷新恢复页无横向溢出", reloaded?.width === 1920 && !reloaded?.overflow, reloaded);
  await shot(185, "刷新恢复-1920");
}

try {
  await run();
} catch (error) {
  results.fatal = String(error?.stack || error);
  const pending = STAGES.find((name) => results.stages[name].assertions.length === 0);
  if (pending) check(pending, "彩排中断", false, results.fatal);
} finally {
  for (const name of STAGES) {
    const stage = results.stages[name];
    stage.pass = stage.assertions.length > 0 && stage.failed === 0;
  }
  results.failedStages = STAGES.filter((name) => !results.stages[name].pass);
  results.failureRate = results.failedStages.length / STAGES.length;
  mkdirSync(dirname(RESULT_FILE), { recursive: true });
  writeFileSync(RESULT_FILE, JSON.stringify(results, null, 2));
  console.log("D7_REHEARSAL_RESULTS=" + JSON.stringify(results));
  console.log("D7_FAILED_STAGES=" + results.failedStages.join(","));
  console.log("D7_STAGE_FAILURE_RATE=" + results.failureRate.toFixed(3));
  if (results.fatal) console.log("D7_FATAL=" + results.fatal);
  if (ws) ws.close();
  proc.kill();
  process.exit(results.failedStages.length || results.fatal ? 1 : 0);
}
