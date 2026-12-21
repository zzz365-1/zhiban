import { applyItemCorrection, normalizeCorrectionValue } from "../app/lib/correction.js";
import { buildRouteEvents } from "../app/lib/routeEvents.js";
import { buildCompletionLog } from "../app/lib/shareText.js";

const NOW = new Date("2026-12-21T08:00:00.000Z");
const original = {
  _source: "rule",
  items: [{
    name: "参加虚构说明会",
    kind: "event",
    date: "2027年1月10日",
    dateStatus: "ok",
    time: "14:00",
    location: "虚构楼A101",
    materials: [
      { name: "学生证", ready: true },
      { name: "报名表", ready: false },
    ],
    status: { date: "ok", time: "ok", location: "ok", materials: "ok" },
    evidence: {
      quote: "说明会定于2027年1月10日14:00在虚构楼A101举行。",
      fields: { location: { quote: "在虚构楼A101举行" } },
    },
    progress: "已办理",
    completedAt: "2026-12-20T08:00:00.000Z",
    completedEvidence: "原通知依据",
  }],
};

const named = applyItemCorrection(original, 0, "name", "参加修订后的虚构说明会", NOW);
const dated = applyItemCorrection(original, 0, "date", "2027-01-12", NOW);
const timed = applyItemCorrection(original, 0, "time", "9：05", NOW);
const located = applyItemCorrection(original, 0, "location", "虚构楼B202", NOW);
const materialized = applyItemCorrection(original, 0, "materials", "学生证、身份证复印件、学生证", NOW);
const invalidDate = applyItemCorrection(original, 0, "date", "2027-13-40", NOW);
const unchanged = applyItemCorrection(original, 0, "name", "参加虚构说明会", NOW);
const events = buildRouteEvents([{ id: "n1", title: "虚构通知", analysis: located.analysis }], NOW);
const completedLog = buildCompletionLog([{ id: "n1", title: "虚构通知", analysis: materialized.analysis }]);

const cases = [
  ["名称已修改", named.analysis.items[0].name, "参加修订后的虚构说明会"],
  ["原分析对象不被修改", original.items[0].name, "参加虚构说明会"],
  ["来源改为人工", named.analysis._source, "manual"],
  ["名称人工标记", named.analysis.items[0]._manualFields.name, true],
  ["记录来源", named.record.source, "manual_correction"],
  ["记录时间", named.record.time, NOW.getTime()],
  ["记录修改前", named.record.changes[0].from, "参加虚构说明会"],
  ["记录修改后", named.record.changes[0].to, "参加修订后的虚构说明会"],
  ["记录保留事项证据", named.record.changes[0].quote, original.items[0].evidence.quote],
  ["办结时间不被覆盖", named.analysis.items[0].completedAt, original.items[0].completedAt],
  ["日期标准化", dated.analysis.items[0].date, "2027年1月12日"],
  ["日期状态可进入日历", dated.analysis.items[0].status.date, "ok"],
  ["非法日期被拒绝", invalidDate.ok, false],
  ["非法日期不写回", invalidDate.analysis, original],
  ["全角冒号时间标准化", timed.analysis.items[0].time, "09:05"],
  ["非法时间被拒绝", normalizeCorrectionValue("time", "25:00").ok, false],
  ["时间允许清空", applyItemCorrection(original, 0, "time", "", NOW).analysis.items[0].status.time, "not_mentioned"],
  ["地点已修改", located.analysis.items[0].location, "虚构楼B202"],
  ["地点保留字段级证据", located.record.changes[0].quote, "在虚构楼A101举行"],
  ["日历同步新地点", events[0].location, "虚构楼B202"],
  ["材料去重", materialized.analysis.items[0].materials.length, 2],
  ["同名材料保留准备状态", materialized.analysis.items[0].materials[0].ready, true],
  ["新材料默认未准备", materialized.analysis.items[0].materials[1].ready, false],
  ["办结清单同步新材料", completedLog.includes("材料：学生证、身份证复印件"), true],
  ["办结清单保留原办结证据", completedLog.includes("原办结证据") || completedLog.includes("原通知依据"), true],
  ["相同值不制造历史", unchanged.record, null],
  ["相同值返回原分析", unchanged.analysis, original],
  ["空事项名被拒绝", normalizeCorrectionValue("name", "").ok, false],
  ["日期允许清空", applyItemCorrection(original, 0, "date", "", NOW).analysis.items[0].dateStatus, "not_mentioned"],
  ["不存在事项被拒绝", applyItemCorrection(null, 0, "name", "事项", NOW).ok, false],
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
console.log(`CORRECTION_TEST_OK=${cases.length - failed} BAD=${failed} TOTAL=${cases.length}`);
process.exit(failed ? 1 : 0);
