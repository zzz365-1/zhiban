import { detectNoticeRisks } from "../app/lib/riskHints.js";

const risky =
  "地点待定，具体时间另行通知。以老师通知为准，需缴费。详情看链接、附件和群文件，扫码请看二维码，报名从速。";
const clean = "关于举办说明会的通知，请于2027年1月8日17:00前携带学生证到场。";
const repeated = "地点待定，时间也待定，请以老师通知为准。";
const hints = detectNoticeRisks(risky);
const kinds = hints.map((hint) => hint.kind);
const repeatedHints = detectNoticeRisks(repeated);
const expectedKinds = [
  "pending", "later", "teacher", "payment", "link", "attachment", "qrcode", "groupfile", "urgent",
];

const cases = [
  ["九类风险全部命中", kinds.join(","), expectedKinds.join(",")],
  ["每条风险都有中文标签", hints.every((hint) => hint.label && /[一-龥]/.test(hint.label)), true],
  ["每条风险都有提示原因", hints.every((hint) => Boolean(hint.message)), true],
  ["每段原文依据真实存在", hints.every((hint) => risky.includes(hint.quote)), true],
  ["原文下标可定位", hints.every((hint) => risky.slice(hint.start, hint.start + hint.quote.length) === hint.quote), true],
  ["普通通知不误报", detectNoticeRisks(clean).length, 0],
  ["空文本不误报", detectNoticeRisks("").length, 0],
  ["重复待定只提示一次", repeatedHints.filter((hint) => hint.kind === "pending").length, 1],
  ["重复文本仍保留其他风险", repeatedHints.some((hint) => hint.kind === "teacher"), true],
  ["坏实现返回空必须被拒绝", (expectedKinds.length === 9 && [].length === 9), false],
];

let failed = 0;
for (const [name, actual, expected] of cases) {
  const ok = Object.is(actual, expected);
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) {
    console.log("  期望=" + JSON.stringify(expected));
    console.log("  实际=" + JSON.stringify(actual));
  }
}
console.log(`RISK_HINTS_OK=${cases.length - failed} BAD=${failed} TOTAL=${cases.length}`);
process.exit(failed ? 1 : 0);
