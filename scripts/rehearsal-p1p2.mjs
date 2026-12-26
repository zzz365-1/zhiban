/**
 * P1/P2 浏览器端验收：窄屏导航与主链布局、阶段式进度反馈、本机备份与恢复。
 * 全部输入为虚构测试通知，通过真实按钮与文件选择事件驱动页面。
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.P1P2_BASE || "http://127.0.0.1:3000";
const PORT = Number(process.env.P1P2_CDP_PORT || 9443);
const RESULT_FILE = join(ROOT, "tmp", "p1p2-browser.json");

const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find((p) => existsSync(p));
if (!EDGE) throw new Error("本机没有 Edge，不能冒充浏览器验收");
const profile = mkdtempSync(join(tmpdir(), "zhiban-p1p2-edge"));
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

function check(label, ok, actual) {
  total += 1;
  if (!ok) failed += 1;
  console.log((ok ? "PASS " : "FAIL ") + label + " => " + JSON.stringify(actual));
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
    if (m.id && send.pending.has(m.id)) {
      send.pending.get(m.id)(m);
      send.pending.delete(m.id);
    }
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 375, height: 812, deviceScaleFactor: 1, mobile: true,
  });
  await sleep(900);
  await evaluate("(()=>{localStorage.clear();return true})()");
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(1600);
  await evaluate(`(()=>{
    const b=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('进入工作台')&&e.getBoundingClientRect().width>0);
    if(b)b.click();return true;
  })()`);
  await waitFor(async () => evaluate(`!!document.querySelector('ol[aria-label="校园事务办理主链"]')`), 15000);
  await sleep(700);

  // 1. 375 像素窄屏导航与主链布局
  const narrow = await evaluate(`(()=>{
    const nav=document.querySelector('nav[aria-label="主导航"]');
    const names=['工作台','我的通知','日历','变更记录'];
    const btns=Array.from(nav.querySelectorAll('button')).filter(e=>names.some(n=>(e.textContent||'').includes(n))&&e.getBoundingClientRect().width>0);
    const tops=[...new Set(btns.map(e=>Math.round(e.getBoundingClientRect().top)))];
    const ol=document.querySelector('ol[aria-label="校园事务办理主链"]');
    const lis=ol?Array.from(ol.querySelectorAll('li')):[];
    const liTops=[...new Set(lis.map(e=>Math.round(e.getBoundingClientRect().top)))];
    const overflow=lis.some(e=>e.getBoundingClientRect().right>window.innerWidth+1);
    const navKids=Array.from(nav.querySelectorAll('*')).map(e=>({tag:e.tagName,cls:(e.className||'').toString().slice(0,60),right:Math.round(e.getBoundingClientRect().right),w:Math.round(e.getBoundingClientRect().width)})).filter(x=>x.right>window.innerWidth+1);
    return {
      navCount: btns.length, navRows: tops.length,
      navScrollOverflow: nav.scrollWidth>nav.clientWidth+2,
      navClient: nav.clientWidth, navScroll: nav.scrollWidth, navKids,
      liCount: lis.length, liRows: liTops.length, liOverflow: overflow,
      liRects: lis.map(e=>{const r=e.getBoundingClientRect();return {t:Math.round(r.top),l:Math.round(r.left),r:Math.round(r.right),w:Math.round(r.width),text:(e.textContent||'').trim()}}),
      docScroll: document.documentElement.scrollWidth, innerW: window.innerWidth,
      docOverflow: document.documentElement.scrollWidth>window.innerWidth+2,
    };
  })()`);
  details.push({ narrow });
  const row1 = narrow.liRects.filter((x) => x.t === narrow.liRects[0]?.t)
    .sort((a, b) => a.l - b.l).map((x) => x.text);
  const row2 = narrow.liRects.filter((x) => x.t !== narrow.liRects[0]?.t)
    .sort((a, b) => a.l - b.l).map((x) => x.text);
  details.push({ narrowOrder: [row1, row2] });
  check("375px 导航四项完整可见", narrow.navCount === 4, narrow.navCount);
  check("375px 导航不横向滚动", narrow.navScrollOverflow === false, narrow.navScrollOverflow);
  check("375px 导航两行两列", narrow.navRows === 2, narrow.navRows);
  check("375px 主链五步完整可见", narrow.liCount === 5, narrow.liCount);
  check("375px 主链两行布局", narrow.liRows === 2, narrow.liRows);
  check("375px 主链按行顺序正确",
    JSON.stringify([row1.length, row2.length]) === JSON.stringify([3, 2]) &&
    row1[0].includes("粘贴通知") && row1[2].includes("回原文核对") &&
    row2[0].includes("确认办理"),
    [row1, row2]);
  check("375px 主链无横向溢出", narrow.liOverflow === false, narrow.liOverflow);
  check("375px 页面无横向溢出", narrow.docOverflow === false, narrow.docOverflow);

  // 2. 桌面 1600 像素布局不变
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1600, height: 900, deviceScaleFactor: 1, mobile: false,
  });
  await sleep(600);
  const desktop = await evaluate(`(()=>{
    const nav=document.querySelector('nav[aria-label="主导航"]');
    const names=['工作台','我的通知','日历','变更记录'];
    const btns=Array.from(nav.querySelectorAll('button')).filter(e=>names.some(n=>(e.textContent||'').includes(n))&&e.getBoundingClientRect().width>0);
    const tops=[...new Set(btns.map(e=>Math.round(e.getBoundingClientRect().top)))];
    const ol=document.querySelector('ol[aria-label="校园事务办理主链"]');
    const lis=ol?Array.from(ol.querySelectorAll('li')):[];
    const liTops=[...new Set(lis.map(e=>Math.round(e.getBoundingClientRect().top)))];
    return { navRows: tops.length, liRows: liTops.length, liCount: lis.length };
  })()`);
  details.push({ desktop });
  check("1600px 导航保持纵向排列", desktop.navRows >= 4, desktop.navRows);
  check("1600px 主链保持五列单行",
    desktop.liCount === 5 && desktop.liRows === 1,
    [desktop.liCount, desktop.liRows]);

  // 3. 解析阶段反馈
  const stage = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const visible=(e)=>e&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>visible(e)&&(e.textContent||'').includes(t));
    btn('新增通知').click();await sleep(400);
    const ta=Array.from(document.querySelectorAll('textarea')).find(visible);
    Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set.call(ta,'关于图书馆闭馆维护的通知\\n图书馆于12月31日闭馆维护，请提前带好随身物品。');
    ta.dispatchEvent(new Event('input',{bubbles:true}));await sleep(200);
    const seen=[];
    const obs=new MutationObserver(()=>{
      for(const s of document.querySelectorAll('[role="status"]')){
        const t=(s.textContent||'').trim();
        if(t&&!seen.includes(t))seen.push(t);
      }
    });
    obs.observe(document.body,{childList:true,subtree:true,characterData:true});
    btn('开始解析').click();
    await sleep(1800);
    obs.disconnect();
    const s=document.querySelector('[role="status"]');
    if(s){const t=(s.textContent||'').trim();if(t&&!seen.includes(t))seen.push(t);}
    return { early: seen.join(' | '), body: document.body.innerText };
  })()`);
  details.push({ stageEarly: stage.early });
  check("解析中显示真实阶段提示",
    /正在本地整理|正在请模型核对|正在生成办理事项/.test(stage.early),
    stage.early);
  check("解析后页面出现通知结果", stage.body.includes("随身物品"), stage.body.includes("随身物品"));

  // 4. 备份与恢复：入口、合法导入、重复导入不覆盖、坏文件报错、导出不报错
  const backup = await evaluate(`(async()=>{
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const visible=(e)=>e&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;
    const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>visible(e)&&(e.textContent||'').includes(t));
    const openBtn=btn('备份与恢复');
    if(!openBtn)return {entry:false};
    openBtn.click();await sleep(300);
    const dialog=document.querySelector('[role="dialog"][aria-label="备份与恢复"]');
    if(!dialog)return {entry:true,dialog:false};
    const input=dialog.querySelector('input[type="file"]');
    const payload=JSON.stringify({
      app:'zhiban',format:'notice-backup',version:1,
      exportedAt:'2026-12-26T06:30:00.000Z',
      notices:[{id:'p1p2_restore_1',text:'关于备份恢复验证的虚构通知',title:'关于备份恢复验证的虚构通知',items:[]}]
    });
    function setFile(text){
      const dt=new DataTransfer();
      dt.items.add(new File([text],'backup.json',{type:'application/json'}));
      input.files=dt.files;
      input.dispatchEvent(new Event('change',{bubbles:true}));
    }
    setFile(payload);await sleep(400);
    const firstPreview=dialog.innerText;
    const confirm=Array.from(dialog.querySelectorAll('button')).find(e=>(e.textContent||'').includes('确认导入'));
    if(confirm)confirm.click();
    await sleep(400);
    btn('备份与恢复').click();await sleep(300);
    const dialog2=document.querySelector('[role="dialog"][aria-label="备份与恢复"]');
    const input2=dialog2.querySelector('input[type="file"]');
    const dt2=new DataTransfer();
    dt2.items.add(new File([payload],'backup.json',{type:'application/json'}));
    input2.files=dt2.files;
    input2.dispatchEvent(new Event('change',{bubbles:true}));
    await sleep(400);
    const secondPreview=dialog2.innerText;
    const dt3=new DataTransfer();
    dt3.items.add(new File(['{坏文件'],'bad.json',{type:'application/json'}));
    input2.files=dt3.files;
    input2.dispatchEvent(new Event('change',{bubbles:true}));
    await sleep(400);
    const badAlert=dialog2.querySelector('[role="alert"]');
    const exportBtn=Array.from(dialog2.querySelectorAll('button')).find(e=>(e.textContent||'').includes('导出为文件'));
    let exportError='';
    if(exportBtn){exportBtn.click();await sleep(250);const a=dialog2.querySelector('[role="alert"]');exportError=a?(a.textContent||''):'';}
    return {
      entry:true,dialog:true,firstPreview,secondPreview,
      badAlert:badAlert?(badAlert.textContent||''):'',
      exportError, body:document.body.innerText,
    };
  })()`);
  details.push({ firstPreviewHasAdd: backup.firstPreview?.includes("将新增 1 条") });
  check("顶部有备份与恢复入口", Boolean(backup.entry && backup.dialog), {
    entry: backup.entry, dialog: backup.dialog,
  });
  check("导入前预览将新增 1 条", backup.firstPreview?.includes("将新增 1 条"), backup.firstPreview?.slice(-180));
  check("确认导入后通知进入列表", backup.body?.includes("关于备份恢复验证的虚构通知"), backup.body?.includes("关于备份恢复验证的虚构通知"));
  check("重复导入提示跳过不覆盖", backup.secondPreview?.includes("已有 1 条将被跳过"), backup.secondPreview?.slice(-180));
  check("重复导入无可新增条数", backup.secondPreview?.includes("没有可新增的通知"), backup.secondPreview?.includes("没有可新增的通知"));
  check("坏文件给出可读错误", backup.badAlert?.includes("不是有效的备份文件"), backup.badAlert);
  check("导出为文件不报错", backup.exportError === "", backup.exportError);

  writeFileSync(RESULT_FILE, JSON.stringify({ total, failed, details }, null, 2), "utf8");
  console.log(`P1P2_BROWSER_OK=${total - failed} BAD=${failed} TOTAL=${total}`);
  if (failed > 0) process.exitCode = 1;
}

try {
  await run();
} finally {
  proc.kill("SIGKILL");
}
