import {
  COMPLETION_ACKS,
  buildCompletionChecklist,
  canConfirmCompletion,
} from "../app/lib/completionConfirm.js";

const item = {
  name: "提交报名表",
  date: "2027年1月8日",
  time: "17:00",
  location: "创新服务中心A201",
  materials: [
    { name: "报名表", ready: true },
    { name: "学生证", ready: false },
  ],
  evidence: { quote: "请于2027年1月8日17:00前将报名表交至创新服务中心A201。" },
};

const checklist = buildCompletionChecklist(item);
const fallback = buildCompletionChecklist(
  { name: "参加说明会", date: null, time: null, location: null, materials: [] },
  "通知全文"
);
const allChecks = Object.fromEntries(COMPLETION_ACKS.map((ack) => [ack.key, true]));
const partialChecks = { checkedSource: true, knowBoundary: true };

const cases = [
  ["清单包含事项名", checklist.name, "提交报名表"],
  ["清单包含日期时间", checklist.time, "2027年1月8日 17:00"],
  ["清单包含地点", checklist.location, "创新服务中心A201"],
  ["清单合并材料名", checklist.materials, "报名表、学生证"],
  ["清单优先使用字段依据", checklist.evidence, item.evidence.quote],
  ["缺证据时使用通知原文", fallback.evidence, "通知全文"],
  ["缺字段明确写未提及", fallback.time, "原文未提及"],
  ["明确本机办结边界", checklist.boundary.includes("不代表学校或外部平台已受理"), true],
  ["三项确认缺一不可", canConfirmCompletion(partialChecks), false],
  ["三项齐全才可确认", canConfirmCompletion(allChecks), true],
  ["旧行为直接确认必须被拒绝", canConfirmCompletion({}), false],
  ["确认项文案共三条", COMPLETION_ACKS.length, 3],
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
console.log(`COMPLETION_CONFIRM_OK=${cases.length - failed} BAD=${failed} TOTAL=${cases.length}`);
process.exit(failed ? 1 : 0);
