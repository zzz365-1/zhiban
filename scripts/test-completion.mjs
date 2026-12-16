import { applyCompletionProgress } from "../app/lib/completion.js";
import { buildCompletionLog } from "../app/lib/shareText.js";

const NOW = new Date("2026-12-16T03:30:00.000Z");
const base = {
  name: "提交纸质申请表",
  progress: "待办理",
  materials: [{ name: "纸质申请表", ready: false }],
  evidence: { quote: "请于11月5日下午5点前报送至学生工作处A302办公室。" },
};
const done = applyCompletionProgress(base, "已办理", "通知全文", NOW);
const revoked = applyCompletionProgress(done, "待办理", "通知全文", NOW);
const log = buildCompletionLog([
  { id: "n1", title: "评审通知", text: "通知全文", analysis: { items: [done] } },
]);

const cases = [
  ["完成时间使用注入的当前时间", done.completedAt, NOW.toISOString()],
  ["优先保留事项原句", done.completedEvidence, base.evidence.quote],
  ["事项字段不被办结覆盖", done.materials, base.materials],
  ["原对象不被修改", base.progress, "待办理"],
  ["原对象不被补写时间", Object.hasOwn(base, "completedAt"), false],
  ["撤销清除完成时间", revoked.completedAt, null],
  ["撤销清除完成依据", revoked.completedEvidence, null],
  [
    "事项缺少证据时使用通知原文",
    applyCompletionProgress({ name: "事项" }, "已办理", "通知原文兜底", NOW)
      .completedEvidence,
    "通知原文兜底",
  ],
  [
    "直接 quote 是第二优先级",
    applyCompletionProgress(
      { name: "事项", quote: "事项直接原句" },
      "已办理",
      "通知全文",
      NOW
    ).completedEvidence,
    "事项直接原句",
  ],
  ["核对清单包含事项名", log.includes("提交纸质申请表"), true],
  ["核对清单包含完成时间", log.includes("完成于"), true],
  ["核对清单包含事项原句", log.includes(base.evidence.quote), true],
  [
    "没有完成时间和进度时不进入清单",
    buildCompletionLog([
      { title: "通知", analysis: { items: [{ name: "事项", progress: "已办理" }] } },
    ]),
    "【知办】暂无已办结事项",
  ],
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
console.log(`COMPLETION_TEST_OK=${cases.length - failed} BAD=${failed} TOTAL=${cases.length}`);
process.exit(failed ? 1 : 0);
