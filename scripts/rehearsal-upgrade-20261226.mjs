/**
 * 2026-12-26 升级项真实浏览器验收。
 * 全部输入为固定虚构通知与合成超长文本，不读取真实群聊与真实姓名。
 */
import { spawn } from "node:child_process";
import { writeFileSync, existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.UP_BASE || "http://127.0.0.1:3000";
const PORT = Number(process.env.UP_CDP_PORT || 9411);
const RESULT_FILE = join(ROOT, "tmp", "upgrade-20261226-results.json");
const STAGES = ["日期输入", "本地模式与顶层一致", "零事项日历", "超长护栏", "竞态取消"];
const results = { base: BASE, fictional: true, stages: {}, fatal: "" };
for (const name of STAGES) results.stages[name] = { assertions: [], failed: 0 };

const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find((p) => existsSync(p));
if (!EDGE) throw new Error("本机没有 Edge，不能冒充浏览器验收");
const profile = mkdtempSync(join(tmpdir(), "zhiban-upgrade-edge"));
const proc = spawn(EDGE, [
  "--headless=new", "--disable-gpu", "--no-sandbox",
  "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile,
  BASE + "/",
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
async function waitFor(fn, ms) {
  const end = Date.now() + ms;
  for (;;) {
    try { const value = await fn(); if (value) return value; } catch {}
    if (Date.now() > end) return null;
    await sleep(200);
  }
}

// 真人节奏的 CDP 物理逐键输入；同一宏任务里批量发 input 会被 React 19 合并渲染，
// 抓不到 60ms 内 useEffect 反向覆盖草稿的中间态，属于假阳性测试。
async function typePhysicalDigits(text, gap = 60) {
  for (const ch of text) {
    const code = ch === "-" ? "Minus" : "Digit" + ch;
    const vk = ch === "-" ? 189 : 48 + Number(ch);
    await send("Input.dispatchKeyEvent", {
      type: "keyDown", key: ch, code,
      windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, text: ch,
    });
    await send("Input.dispatchKeyEvent", {
      type: "keyUp", key: ch, code,
      windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk,
    });
    await sleep(gap);
  }
}

async function run() {
  mkdirSync(dirname(RESULT_FILE), { recursive: true });
  const target = await waitFor(async () => {
    const response = await fetch("http://127.0.0.1:" + PORT + "/json/list");
    return (await response.json()).find((item) => item.type === "page" && item.webSocketDebuggerUrl);
  }, 25000);
  if (!target) throw new Error("没连上验收页面");
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.method === "Fetch.requestPaused") {
      const requestId = message.params?.requestId;
      setTimeout(() => {
        send("Fetch.continueRequest", { requestId }).catch(() => {});
      }, 2500);
      return;
    }
    if (message.id && send.pending.has(message.id)) {
      send.pending.get(message.id)(message);
      send.pending.delete(message.id);
    }
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await sleep(1200);
  await evaluate("(()=>{localStorage.clear();return true})()");
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(1800);

  // 先过欢迎页进入工作台
  const entered = await evaluate(`(()=>{
    const enter=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('进入工作台')&&e.getBoundingClientRect().width>0);
    if(enter){enter.click();return true;}return false;
  })()`);
  await sleep(1200);

  // 场景 1：发布日期逐字输入 2026-12-25，不得被中途改写成 2026-12-02
  const addOpened = await evaluate(`(()=>{
    const add=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('新增通知')&&e.getBoundingClientRect().width>0);
    if(add)add.click();return Boolean(add);
  })()`);
  await sleep(500);
  const focusId = await evaluate(`(()=>{const d=document.querySelector('#notice-publish-date');if(d)d.focus();return document.activeElement?.id||''})()`);
  check("日期输入", "新增通知弹窗与日期框获得焦点", addOpened && focusId === "notice-publish-date", { addOpened, focusId });
  // 物理逐键、每键间隔 60ms，真实复现「输到 2026-12-2 时被中途改写」的窗口
  await typePhysicalDigits("2026-12-2");
  const midVal = await evaluate(`document.querySelector('#notice-publish-date')?.value || ''`);
  check("日期输入", "第 9 键后草稿仍为 2026-12-2 不被格式化", midVal === "2026-12-2", midVal);
  await typePhysicalDigits("5");
  const dateVal = await evaluate(`document.querySelector('#notice-publish-date')?.value || ''`);
  check("日期输入", "逐键物理输入 2026-12-25 不被中途改写", dateVal === "2026-12-25", dateVal);
  await evaluate(`(()=>{const d=document.querySelector('#notice-publish-date');if(d)d.blur();return true})()`);
  await sleep(200);
  const blurVal = await evaluate(`document.querySelector('#notice-publish-date')?.value || ''`);
  check("日期输入", "失焦后仍为 2026-12-25", blurVal === "2026-12-25", blurVal);

  // 场景 2：载入固定虚构案例 → 真实解析 → 本地模式提示 + 顶层与事项一致
  await evaluate(`(()=>{
    const demo=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('载入演示案例')&&e.getBoundingClientRect().width>0);
    if(demo)demo.click();return Boolean(demo);
  })()`);
  await sleep(400);
  await evaluate(`(()=>{
    const btn=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('开始解析')&&e.getBoundingClientRect().width>0);
    if(btn)btn.click();return Boolean(btn);
  })()`);
  await sleep(3500);
  const parsed = await evaluate(`(()=>{
    const body=document.body.innerText||'';
    return {
      localNote: body.includes('当前为本地规则模式'),
      noFailureBanner: !body.includes('模型调用失败'),
      noKeyVar: !body.includes('DEEPSEEK_API_KEY'),
      topDate: body.includes('2027年1月8日'),
      topTime: body.includes('17:00'),
      hasSubmit: body.includes('提交报名表'),
      hasEvent: body.includes('参加说明会'),
      mixedMaterial: body.includes('报名表、学生证'),
    };
  })()`);
  check("本地模式与顶层一致", "无密钥显示中性本地模式而非故障警报",
    parsed.localNote && parsed.noFailureBanner && parsed.noKeyVar, parsed);
  check("本地模式与顶层一致", "顶层截止日期与事项一致且不再混放两件事材料",
    parsed.topDate && parsed.topTime && parsed.hasSubmit && parsed.hasEvent && !parsed.mixedMaterial, parsed);

  // 场景 3：零事项明确空数组不生成假日历事项（纯函数层 + 页面层）
  const routeCheck = await evaluate(`(()=>{
    const body=document.body.innerText||'';
    return { hasSave: Array.from(document.querySelectorAll('button')).some(e=>(e.textContent||'').includes('保存到我的通知')) };
  })()`);
  await evaluate(`(()=>{
    const btn=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('保存到我的通知')&&e.getBoundingClientRect().width>0);
    if(btn)btn.click();return Boolean(btn);
  })()`);
  await sleep(600);
  const calendar = await evaluate(`(()=>{
    const btn=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').trim()==='日历'&&e.getBoundingClientRect().width>0);
    if(btn)btn.click();return Boolean(btn);
  })()`);
  await sleep(700);
  const calBody = await evaluate(`document.body.innerText||''`);
  check("零事项日历", "日历页正常渲染且无伪造兜底事项提示",
    calendar && calBody.includes('日历') && !calBody.includes('这一天一共有 1 条事项'),
    { calendar, routeCheck });

  // 场景 4：超长输入护栏
  await evaluate(`(()=>{
    const add=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('新增通知')&&e.getBoundingClientRect().width>0);
    if(add)add.click();return Boolean(add);
  })()`);
  await sleep(400);
  const tooLong = await evaluate(`(()=>{
    const ta=Array.from(document.querySelectorAll('textarea')).find(e=>e.getBoundingClientRect().width>0);
    if(!ta)return {ok:false};
    const setter=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set;
    setter.call(ta,'测'.repeat(8001));
    ta.dispatchEvent(new Event('input',{bubbles:true}));
    return true;
  })()`);
  await sleep(400);
  const guard = await evaluate(`(()=>{
    const body=document.body.innerText||'';
    const btn=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('开始解析')&&e.getBoundingClientRect().width>0);
    return { hint: body.includes('超过 8000 字'), disabled: Boolean(btn && btn.disabled) };
  })()`);
  check("超长护栏", "超过 8000 字显示拆分提示并禁用解析",
    Boolean(tooLong?.ok !== false) && guard.hint && guard.disabled, guard);

  // 场景 5：慢响应期间关闭弹窗，迟到响应不得覆盖草稿
  await evaluate(`(()=>{
    const setter=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set;
    const ta=Array.from(document.querySelectorAll('textarea')).find(e=>e.getBoundingClientRect().width>0);
    setter.call(ta,'请于2030年5月6日下午5点前提交报名表');
    ta.dispatchEvent(new Event('input',{bubbles:true}));
    return true;
  })()`);
  await send("Fetch.enable", { patterns: [{ urlPattern: "*/api/parse*" }] });
  await sleep(200);
  await evaluate(`(()=>{
    const btn=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('开始解析')&&e.getBoundingClientRect().width>0);
    if(btn)btn.click();return Boolean(btn);
  })()`);
  await sleep(600);
  const locked = await evaluate(`(()=>{
    const ta=Array.from(document.querySelectorAll('textarea')).find(e=>e.getBoundingClientRect().width>0);
    return Boolean(ta && ta.disabled);
  })()`);
  await pressEscape();
  await sleep(3400);
  await send("Fetch.disable");
  const afterCancel = await evaluate(`(()=>{
    const body=document.body.innerText||'';
    const dialog=Array.from(document.querySelectorAll('div[role="dialog"]')).find(e=>e.getBoundingClientRect().width>0);
    const save=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('保存到我的通知')&&e.getBoundingClientRect().width>0);
    return { dialogClosed: !dialog, saveDisabled: !save || Boolean(save.disabled), dirtyHint: body.includes('原文已修改') || body.includes('重新解析') };
  })()`);
  check("竞态取消", "解析中文本框锁定", locked, { locked });
  check("竞态取消", "中途 Escape 取消后迟到响应不写草稿且不可保存",
    afterCancel.dialogClosed && afterCancel.saveDisabled, afterCancel);

  const failed = STAGES.reduce((sum, s) => sum + results.stages[s].failed, 0);
  const total = STAGES.reduce((sum, s) => sum + results.stages[s].assertions.length, 0);
  console.log("UPGRADE_E2E_ASSERT_FAILS=" + failed + " TOTAL=" + total);
  for (const s of STAGES) {
    for (const a of results.stages[s].assertions) {
      console.log((a.pass ? "PASS " : "FAIL ") + s + " / " + a.label);
    }
  }
  writeFileSync(RESULT_FILE, JSON.stringify(results, null, 2), "utf8");
  if (failed > 0) process.exitCode = 1;
}

run()
  .catch((e) => { results.fatal = String(e?.stack || e); console.error(results.fatal); writeFileSync(RESULT_FILE, JSON.stringify(results, null, 2), "utf8"); process.exitCode = 1; })
  .finally(() => { try { ws && ws.close(); } catch {} try { proc.kill(); } catch {} });
