import assert from "node:assert/strict";
import { evaluateRealCases, buildPublicReport, summarizeResults } from "./real-data-eval.mjs";

const cases = [
  {
    id: "T01",
    category: "虚构材料",
    publishedAt: "2026-11-04T08:00:00+08:00",
    text: "请明天下午5点前将虚构回执交至虚构办公室。",
    expect: [{ nameKeywords: ["回执"], timeType: "deadline", date: "2026-11-05", time: "17:00", location: "虚构办公室", materials: ["虚构回执", "不存在材料"] }],
  },
  {
    id: "T02",
    category: "虚构无动作",
    publishedAt: "2026-11-04T08:00:00+08:00",
    text: "秘密姓名与秘密群聊原文不应进入公开报告。",
    expect: [{ nameKeywords: ["不存在事项"], timeType: "deadline", date: null, time: null, location: null, materials: [] }],
  },
];

const results = evaluateRealCases(cases, { iterations: 3 });
assert.equal(results.length, 2);
assert.equal(results[0].runOk, true, "明确动作应跑通");
assert.equal(results[0].comparisons[0].fields.date, true, "明天应使用样本自己的基准日");
assert.equal(results[0].materialMissing, 1, "人工预期材料缺失应计一件");
assert.equal(results[1].runOk, false, "零事项不能算跑通");
assert.equal(results[1].crashed, false, "零事项不等于崩溃");

const summary = summarizeResults(results);
assert.equal(summary.total.cases, 2);
assert.equal(summary.total.runOk, 1);
assert.equal(summary.total.materialMissing, 1);
assert.equal(summary.total.fields.date.total, 2, "缺失事项也必须进入字段分母");

const report = buildPublicReport(results, { iterations: 3 });
assert.ok(!report.includes("秘密姓名"), "公开报告不得泄露原文");
assert.ok(!report.includes("虚构回执"), "公开报告不得泄露实际事项名");
assert.ok(!report.includes("私有样本"), "公开报告不得包含命令行私有路径占位");
assert.ok(report.includes("T01") && report.includes("虚构材料"), "公开报告保留匿名编号与类型");

console.log("真实样本统计器测试通过，8 条断言");
