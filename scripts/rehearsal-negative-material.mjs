/**
 * 133 号与 134 号真实 AI 协作链的浏览器端验收。
 * 通过真实按钮新增通知、解析并读界面结果，全部输入为虚构测试文本。
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.NM_BASE || "http://127.0.0.1:3000";
const PORT = Number(process.env.NM_CDP_PORT || 9433);
const RESULT_FILE = join(ROOT, "tmp", "negative-material-browser.json");
const CASES = [
  {
    label: "维护通知否定报名",
    text: "关于图书馆自习区闭馆维护的通知\n各位读者：图书馆自习区12月31日22:00至次日8:00闭馆维护，请提前带好随身物品，无需报名。",
    mustHave: ["随身物品"],
    mustNotHave: ["无需报名", "提交报名表"],
  },
  {
    label: "讲座无需材料",
    text: "关于讲座的通知\n本次讲座无需提交任何材料，欢迎同学参加。",
    mustHave: ["参加讲座"],
    mustNotHave: ["任何材料", "欢迎同学参加"],
  },
  {
    label: "先否定后肯定并列",
    text: "关于实事的通知\n无需交纸质版，须交报名表。",
    mustHave: ["报名表"],
    mustNotHave: ["无需交纸质版", "纸质版"],
  },
  {
    label: "第四轮请带好不残留补语",
    text: "关于证件核验的通知\n请同学们按时入场，请带好身份证和学生证。",
    mustHave: ["身份证", "学生证"],
    mustNotHave: ["好身份证"],
  },
  {
    label: "第四轮无需提前提交副词间隔",
    text: "关于比赛的通知\n无需提前提交报名表，比赛当天请携带学生证即可。",
    mustHave: ["学生证"],
    mustNotHave: ["报名表", "学生证即可"],
  },
  {
    label: "第四轮前否后肯同名材料",
    text: "关于报送纸质版的通知\n本次讲座无需提交纸质版，请务必在12月20日前提交纸质版。",
    mustHave: ["纸质版"],
    mustNotHave: ["无需提交纸质版"],
  },
  {
    label: "第五轮否定携带不入事项",
    text: "关于报到的通知\n不用带一寸照片，需带学生证。",
    mustHave: ["提交学生证"],
    mustNotHave: ["一寸照片"],
  },
  {
    label: "第五轮携带毛巾参加活动",
    text: "关于户外活动的通知\n请携带毛巾参加活动。",
    mustHave: ["毛巾"],
    mustNotHave: ["毛巾参加活动"],
  },
  {
    label: "第六轮消防演练显式携带物进事项",
    text: "演练定于12月9日下午3点在南区宿舍楼前集合，请全体同学携带毛巾参加。",
    mustHave: ["毛巾"],
    mustNotHave: ["这类事不用交材料"],
  },
];

const EDGE = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find((p) => existsSync(p));
if (!EDGE) throw new Error("本机没有 Edge，不能冒充浏览器验收");
const profile = mkdtempSync(join(tmpdir(), "zhiban-negmat-edge"));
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
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  const ex = r.result?.exceptionDetails;
  if (ex) throw new Error(ex.exception?.description || ex.text || "页面脚本执行失败");
  return r.result?.result?.value;
}
async function pressEscape() {
  for (const type of ["rawKeyDown", "keyUp"]) {
    await send("Input.dispatchKeyEvent", {
      type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27,
    });
  }
}
async function waitFor(fn, ms) {
  const end = Date.now() + ms;
  for (;;) {
    try { const v = await fn(); if (v) return v; } catch {}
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
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = (event) => {
    const m = JSON.parse(event.data);
    if (m.id && send.pending.has(m.id)) {
      send.pending.get(m.id)(m);
      send.pending.delete(m.id);
    }
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await sleep(1000);
  await evaluate("(()=>{localStorage.clear();return true})()");
  await send("Page.navigate", { url: BASE + "/" });
  await sleep(1600);
  await evaluate(`(()=>{const b=Array.from(document.querySelectorAll('button')).find(e=>(e.textContent||'').includes('进入工作台')&&e.getBoundingClientRect().width>0);if(b)b.click();return true})()`);
  await sleep(900);

  for (const c of CASES) {
    const res = await evaluate(`(async()=>{
      const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
      const visible=(e)=>e&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;
      const btn=(t)=>Array.from(document.querySelectorAll('button')).find(e=>visible(e)&&(e.textContent||'').includes(t));
      const add=btn('新增通知');if(!add)return {opened:false};add.click();await sleep(450);
      const ta=Array.from(document.querySelectorAll('textarea')).find(visible);
      if(!ta)return {opened:true,textarea:false};
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set.call(ta,${JSON.stringify(c.text)});
      ta.dispatchEvent(new Event('input',{bubbles:true}));await sleep(250);
      const parse=btn('开始解析');if(!parse||parse.disabled)return {opened:true,textarea:true,parse:false};
      parse.click();await sleep(1200);
      return {opened:true,textarea:true,parse:true,text:document.body.innerText};
    })()`);
    details.push({ label: c.label, opened: res.opened, parse: res.parse });
    check(c.label + " 真实按钮解析成功", Boolean(res.opened && res.textarea && res.parse), {
      opened: res.opened, textarea: res.textarea, parse: res.parse,
    });
    const body = String(res.text || "");
    for (const w of c.mustHave) check(c.label + " 应保留 " + w, body.includes(w), body.includes(w));
    for (const w of c.mustNotHave) check(c.label + " 不应出现 " + w, !body.includes(w), body.includes(w));
    await pressEscape();
    await sleep(300);
  }

  writeFileSync(RESULT_FILE, JSON.stringify({ total, failed, details }, null, 2), "utf8");
  console.log(`NEGATIVE_MATERIAL_BROWSER_OK=${total - failed} BAD=${failed} TOTAL=${total}`);
  if (failed > 0) process.exitCode = 1;
}

try {
  await run();
} finally {
  proc.kill("SIGKILL");
}
