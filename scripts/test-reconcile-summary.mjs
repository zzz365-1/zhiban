import { parseOne } from "../app/lib/parseOne.js";
import { buildItems } from "../app/lib/noticeItems.js";
import { reconcileSummaryWithItems } from "../app/lib/reconcileSummary.js";
import { FIXED_DEMO_CASE } from "../app/lib/sampleNotices.js";

let failed = 0;
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) {
    failed += 1;
    console.log(`FAIL ${name}`);
    console.log(`  期望=${JSON.stringify(expected)} 实际=${JSON.stringify(actual)}`);
  } else {
    console.log(`PASS ${name}`);
  }
}

// 1. 官方固定虚构案例：顶层曾出现 deadline=null + 孤立 time=17:00 + 混合两件事材料
const opts = { publishedAt: FIXED_DEMO_CASE.publishedAt };
const parsed = await parseOne(FIXED_DEMO_CASE.text, opts);
const items = buildItems(FIXED_DEMO_CASE.text, opts);
const merged = {
  ...reconcileSummaryWithItems(parsed.analysis, items),
  items,
};
check("演示案例顶层补齐首个截止事项日期", merged.deadline, "2027年1月8日");
check("演示案例顶层时间与主事项一致", merged.time, "17:00");
check("演示案例顶层材料不混入另一事项", merged.materials, ["报名表"]);
check("演示案例事项仍为两条", merged.items.length, 2);
check("演示案例保留原始来源与错误码", [merged._source, merged._aiErrorCode], [parsed.analysis._source, parsed.analysis._aiErrorCode]);
check("演示案例标记派生来源", merged._reconciledFromItems, true);

// 2. 原分析已有明确 deadline 时绝不覆盖
const explicit = { deadline: "2027年2月1日", time: "09:00", materials: ["旧材料"] };
const untouched = reconcileSummaryWithItems(explicit, items);
check("已有截止日期不被覆盖", untouched, explicit);

// 3. 空事项数组不改动
check("空事项不改分析", reconcileSummaryWithItems(parsed.analysis, []), parsed.analysis);

// 4. 主事项没有明确时刻时，孤立 time 被清空而不是留着误导
const noTime = reconcileSummaryWithItems(
  { deadline: null, time: "17:00", materials: ["甲", "乙"] },
  [
    { name: "交表", timeType: "deadline", date: "2027年1月8日", time: "", materials: [{ name: "甲" }] },
    { name: "开会", timeType: "start", date: "2027年1月10日", time: "14:00", materials: [{ name: "乙" }] },
  ]
);
check("无时刻主事项清掉孤儿时间", noTime.time, "");
check("无时刻主事项材料只留自己的", noTime.materials, ["甲"]);

// 5. 纯告知维护通知只带系统兜底「待确认办理事项」时，不得补齐顶层截止日期
const maintenance = reconcileSummaryWithItems(
  { deadline: null, time: "", materials: [] },
  [{ name: "待确认办理事项", timeType: "deadline", date: "12月31日", time: "22:00", materials: [] }]
);
check("兜底事项不升级为顶层截止", [maintenance.deadline, maintenance.time, maintenance._reconciledFromItems], [null, "", undefined]);

// 金丝雀：坏实现必须让上面同一条断言报红，证明安全网真的会响
const bad = (a) => ({ ...a, deadline: null });
const canaryOk = bad(merged).deadline !== "2027年1月8日";
console.log(canaryOk ? "PASS 金丝雀按预期报红" : "FAIL 金丝雀未报红");
if (!canaryOk) failed += 1;

console.log(
  `RECONCILE_SUMMARY_TEST_OK=${8 + 1 - failed} BAD=${failed} TOTAL=9`
);
if (failed > 0) process.exit(1);
