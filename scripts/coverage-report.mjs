/**
 * 覆盖率实测报告（纯本地，不联网，不需要密钥）
 * 用法：node scripts/coverage-report.mjs
 *
 * 【为什么要有这个脚本】
 * README 里那句覆盖率之前一直靠人记，记错过两次：
 * 一次把人工判断有日期的条数当成程序抽到的条数，
 * 一次写了个比分母还大的数出来。
 * 数字必须能用一个命令复现，不能靠印象，也不能靠谁说。
 *
 * 【口径】
 * 分母不是全部素材，是「人工逐条判断有值」的那些条。
 * 原文压根没写地点的通知，程序给空是对的，算进分母等于自己吓自己。
 *
 * 【两条路径】
 *   降级路径  本地规则，现场跑
 *   接模型路径 读 scripts/batch-run-031.mjs 已经跑出来的报告，不重复调模型
 *
 * 素材解析出 0 条必须报错，不许把零覆盖渲染成通过（Dec-043）。
 */

import { readFileSync, existsSync } from "node:fs";
import { extractNotice } from "../app/lib/extractNotice.js";
import {
  normalizeChineseDate,
  resolveRelativeDate,
} from "../app/lib/relativeDate.js";
import { isFuzzyDate } from "../app/lib/aiExtract.js";

const SRC = "docs/batch-test-031.md";
const REPORT = "docs/batch-report-031.md";
const NOW = new Date(2026, 10, 2);

if (!existsSync(SRC)) {
  console.error("找不到素材 " + SRC);
  process.exit(1);
}

const raw = readFileSync(SRC, "utf8").replace(/\r\n?/g, "\n");
const parts = raw.split(/\*\*第(\d+)条\*\*/).slice(1);
const items = [];
for (let i = 0; i < parts.length; i += 2) {
  const body = parts[i + 1];
  const jIdx = body.indexOf("判断：");
  const notice = (jIdx >= 0 ? body.slice(0, jIdx) : body)
    .replace(/^---/m, "")
    .trim();
  const judge = jIdx >= 0 ? body.slice(jIdx) : "";
  const jd = judge.match(/截止日期：(.+)/);
  const jl = judge.match(/地点：(.+)/);
  items.push({
    num: Number(parts[i]),
    notice,
    judgeDate: jd ? jd[1].trim() : "",
    judgeLoc: jl ? jl[1].trim() : "",
  });
}

if (items.length === 0) {
  console.error("素材解析出 0 条，脚本不会假装通过（Dec-043）");
  process.exit(1);
}

// 接模型路径的逐条结果从已有报告里读，没有报告就只报降级路径。
const model = new Map();
if (existsSync(REPORT)) {
  const rep = readFileSync(REPORT, "utf8").replace(/\r\n?/g, "\n");
  const blocks = rep.split(/第(\d+)条 来源:/).slice(1);
  for (let i = 0; i < blocks.length; i += 2) {
    const seg = blocks[i + 1].split("\n")[1] || "";
    const d = seg.match(/日期:([^ ]*)/);
    const l = seg.match(/地点:(.*)$/);
    model.set(Number(blocks[i]), {
      date: d && d[1] !== "空" ? d[1] : "",
      loc: l && l[1].trim() !== "空" ? l[1].trim() : "",
    });
  }
}

const missLocalDate = [];
const missLoc = [];

let judgeDateN = 0;
let judgeLocN = 0;
let localDateHit = 0;
let localLocHit = 0;
let modelDateHit = 0;
let modelLocHit = 0;

for (const it of items) {
  const work = normalizeChineseDate(it.notice);
  const r = extractNotice(work);
  let deadline = r.deadline;
  if (deadline && isFuzzyDate(deadline)) {
    const res = resolveRelativeDate(deadline, NOW);
    if (res) deadline = res.normalized;
  }

  const hasDate = it.judgeDate && it.judgeDate !== "空";
  const hasLoc = it.judgeLoc && it.judgeLoc !== "空";
  if (hasDate) judgeDateN++;
  if (hasLoc) judgeLocN++;
  if (hasDate && deadline) localDateHit++;
  if (hasLoc && r.location) localLocHit++;

  if (hasDate && !deadline) missLocalDate.push(it);
  if (hasLoc && !r.location && !(model.get(it.num) || {}).loc) missLoc.push(it);

  const m = model.get(it.num);
  if (m) {
    if (hasDate && m.date) modelDateHit++;
    if (hasLoc && m.loc) modelLocHit++;
  }
}

function pct(a, b) {
  return b === 0 ? "-" : Math.round((a / b) * 100) + "%";
}

// ---------- 关键数值硬断言 ----------
//
// 【为什么要在打印之前做】
// 覆盖率脚本的职责是把「应该多少 / 实际多少」写清楚，不是「有数就算过」。
// 之前没有任何断言：某天本地规则误伤若干条、或模型报告字段读空（如 CRLF 下 68→0），
// 脚本照常打表并 exit 0，离线套件看到“脚本跑完了”就误判通过。
// 这里把八个已经被人工核过、且在 LF 与 CRLF 两种行尾下都一致的数值
// 逐一逐字比对；任何一个不等就打印清楚哪一项、期望多少、实际多少，
// 然后非零退出。不做「大于零」这类宽松判断，不做白名单豁免，
// 也不允许任何一行被静默跳过——只要数值变了，就是需要人来看的事。
//
// 【为什么是这八个】
//   items.length      素材总条数 —— 素材解析出漏条、重复条会直接影响分母。
//   judgeDateN       人工判有截止日期的分母，掉数说明判断区解析出了状况。
//   judgeLocN        人工判有地点的分母，同上。
//   model.size       读到的已有报告条数，掉数说明报告文件的行尾/格式读坏了，
//                    这次 CRLF 误读成 0 就是这一类。
//   localDateHit     本地规则截止日期命中数。
//   localLocHit      本地规则地点命中数。
//   modelDateHit     接模型路径截止日期命中数。
//   modelLocHit      接模型路径地点命中数（这次 CRLF 下 68→0 的受害项，必检）。
// 八个都锁住，任一子口径退化都会被即时抓住，不会靠“其余路径还能打表”蒙混过去。
const EXPECTED = {
  "素材条数": { actual: items.length, expected: 100 },
  "人工判有截止日期条数": { actual: judgeDateN, expected: 91 },
  "人工判有地点条数": { actual: judgeLocN, expected: 70 },
  "读到的已有报告条数": { actual: model.size, expected: 100 },
  "降级路径截止日期命中": { actual: localDateHit, expected: 85 },
  "降级路径地点命中": { actual: localLocHit, expected: 68 },
  "接模型路径截止日期命中": { actual: modelDateHit, expected: 88 },
  "接模型路径地点命中": { actual: modelLocHit, expected: 68 },
};
let assertionFailed = false;
for (const label of Object.keys(EXPECTED)) {
  const { actual, expected } = EXPECTED[label];
  if (actual !== expected) {
    assertionFailed = true;
    console.error(
      "[覆盖率断言失败] " + label + "：期望 " + expected + "，实际 " + actual
    );
  }
}
if (assertionFailed) {
  console.error(
    "关键数值不符，覆盖率报告不作数；请先查清上面每一项的成因再跑。"
  );
  process.exit(1);
}

console.log("========== 覆盖率实测 ==========");
console.log("素材 " + items.length + " 条，基准日 2026年11月2日");
console.log(
  "人工判断有截止日期 " + judgeDateN + " 条，有地点 " + judgeLocN + " 条"
);
console.log(
  "接模型路径" +
    (model.size > 0 ? "（读已有报告 " + model.size + " 条）" : "（没有报告，跳过）")
);
console.log("");
console.log("| 口径 | 截止日期 | 地点 |");
console.log("|---|---|---|");
console.log(
  "| 降级路径（本地规则） | " +
    localDateHit + " / " + judgeDateN + "（" + pct(localDateHit, judgeDateN) + "） | " +
    localLocHit + " / " + judgeLocN + "（" + pct(localLocHit, judgeLocN) + "） |"
);
if (model.size > 0) {
  console.log(
    "| 接模型路径 | " +
      modelDateHit + " / " + judgeDateN + "（" + pct(modelDateHit, judgeDateN) + "） | " +
      modelLocHit + " / " + judgeLocN + "（" + pct(modelLocHit, judgeLocN) + "） |"
  );
}
console.log("");

console.log("降级路径日期没抽到的 " + missLocalDate.length + " 条：");
for (const it of missLocalDate) {
  console.log("  第" + it.num + "条 人工判 " + it.judgeDate + " | " + it.notice.replace(/\s+/g, " ").slice(0, 42));
}
console.log("");
console.log("两条路径地点都没抽到的 " + missLoc.length + " 条：");
for (const it of missLoc) {
  console.log("  第" + it.num + "条 人工判 " + it.judgeLoc + " | " + it.notice.replace(/\s+/g, " ").slice(0, 42));
}
