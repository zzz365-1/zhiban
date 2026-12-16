import {
  getNoticeDetailStatus,
  hasUsableAnalysis,
} from "../app/lib/detailStatus.js";

const status = (analysis, extra = {}) =>
  getNoticeDetailStatus({ parsing: false, selectedId: null, analysis, ...extra });
const fallbackWithItems = {
  _source: "rule_fallback",
  _aiErrorCode: "no_key",
  items: [{ name: "提交虚构申请表", status: { date: "ok" } }],
};
const fallbackEmpty = {
  _source: "rule_fallback",
  _aiErrorCode: "no_key",
  deadline: null,
  eventDate: null,
  location: null,
  materials: [],
  items: [],
};

const cases = [
  ["解析中优先", status(null, { parsing: true }), "解析中"],
  ["已保存优先于旧模型错误码", status(fallbackEmpty, { selectedId: "n1" }), "已保存"],
  ["本地降级有事项不是解析失败", status(fallbackWithItems), "草稿"],
  ["本地降级有待确认事项", status({ ...fallbackWithItems, items: [{ status: { date: "pending" } }] }), "待确认"],
  ["本地降级无任何结果才是解析失败", status(fallbackEmpty), "解析失败"],
  ["本地降级有截止日期属于可用结果", status({ ...fallbackEmpty, deadline: "2027年1月8日" }), "草稿"],
  ["本地降级有活动日期属于可用结果", status({ ...fallbackEmpty, eventDate: "2027年1月10日" }), "草稿"],
  ["本地降级有材料属于可用结果", status({ ...fallbackEmpty, materials: ["虚构申请表"] }), "草稿"],
  ["纯本地结果显示草稿", status({ _source: "rule", items: [{ status: { date: "ok" } }] }), "草稿"],
  ["普通待确认规则保持", status({ items: [{ status: { location: "pending" } }] }), "待确认"],
  ["空状态保持待解析", status(null), "待解析"],
  ["空白字段不算可用结果", hasUsableAnalysis({ title: "  ", materials: [], items: [] }), false],
];

let failed = 0;
for (const [name, actual, expected] of cases) {
  const ok = Object.is(actual, expected);
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) console.log(`  期望=${expected} 实际=${actual}`);
}
console.log(`DETAIL_STATUS_TEST_OK=${cases.length - failed} BAD=${failed} TOTAL=${cases.length}`);
process.exit(failed ? 1 : 0);
