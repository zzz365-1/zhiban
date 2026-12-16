import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { buildItems } from "../app/lib/noticeItems.js";

const FIELD_KEYS = ["name", "timeType", "date", "time", "location"];

function pad2(value) {
  return String(value).padStart(2, "0");
}

function percent(part, total) {
  return total > 0 ? Number(((part / total) * 100).toFixed(1)) : 0;
}

function normalizeDate(value, baseDate) {
  if (value == null || String(value).trim() === "") return null;
  const text = String(value).trim();
  let match = text.match(/^([0-9]{4})[-年]([0-9]{1,2})[-月]([0-9]{1,2})日?$/);
  if (match) return match[1] + "-" + pad2(match[2]) + "-" + pad2(match[3]);
  match = text.match(/^([0-9]{1,2})月([0-9]{1,2})[日号]?$/);
  if (match) return baseDate.getFullYear() + "-" + pad2(match[1]) + "-" + pad2(match[2]);
  return text;
}

function normalizeTime(value) {
  if (value == null || String(value).trim() === "") return null;
  const text = String(value).trim();
  const match = text.match(/^([0-9]{1,2}):([0-9]{1,2})$/);
  return match ? pad2(match[1]) + ":" + pad2(match[2]) : text;
}

function containsEither(expected, actual) {
  const a = expected == null ? "" : String(expected).trim();
  const b = actual == null ? "" : String(actual).trim();
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.includes(b) || b.includes(a);
}

function materialNames(item) {
  return (Array.isArray(item?.materials) ? item.materials : [])
    .map((material) => typeof material === "string" ? material : material?.name || "")
    .filter(Boolean);
}

function nameMatches(expected, actual) {
  const keywords = Array.isArray(expected.nameKeywords) ? expected.nameKeywords : [expected.name || ""];
  const name = actual?.name || "";
  return keywords.filter(Boolean).some((keyword) => name.includes(keyword));
}

function matchScore(expected, actual, baseDate) {
  if (!actual) return -1;
  let score = 0;
  if (nameMatches(expected, actual)) score += 8;
  if (expected.timeType && expected.timeType === actual.timeType) score += 1;
  if (expected.date && expected.date === normalizeDate(actual.date, baseDate)) score += 3;
  if (expected.time && expected.time === normalizeTime(actual.time)) score += 3;
  if (expected.location && containsEither(expected.location, actual.location)) score += 2;
  return score;
}

function alignItems(expectedItems, actualItems, baseDate) {
  const remaining = actualItems.map((item, index) => ({ item, index }));
  const pairs = [];
  for (const expected of expectedItems) {
    let best = null;
    for (const candidate of remaining) {
      if (candidate.used) continue;
      const score = matchScore(expected, candidate.item, baseDate);
      if (!best || score > best.score) best = { ...candidate, score };
    }
    if (best && best.score > 0) {
      best.used = true;
      const target = remaining.find((candidate) => candidate.index === best.index);
      target.used = true;
      pairs.push({ expected, actual: best.item });
    } else {
      pairs.push({ expected, actual: null });
    }
  }
  return pairs;
}

function comparePair(pair, baseDate) {
  const { expected, actual } = pair;
  const fields = {};
  fields.name = Boolean(actual) && nameMatches(expected, actual);
  fields.timeType = Boolean(actual) && expected.timeType === actual.timeType;
  fields.date = Boolean(actual) && (expected.date || null) === normalizeDate(actual.date, baseDate);
  fields.time = Boolean(actual) && (expected.time || null) === normalizeTime(actual.time);
  fields.location = Boolean(actual) && containsEither(expected.location || "", actual.location || "");

  const expectedMaterials = Array.isArray(expected.materials) ? expected.materials : [];
  const actualMaterials = actual ? materialNames(actual) : [];
  const missing = expectedMaterials.filter((wanted) => !actualMaterials.some((value) => containsEither(wanted, value)));
  const extra = actualMaterials.filter((value) => !expectedMaterials.some((wanted) => containsEither(wanted, value)));
  return { fields, materials: { missing, extra } };
}

function emptyStats() {
  return {
    cases: 0,
    runOk: 0,
    crashed: 0,
    countOk: 0,
    fullOk: 0,
    fields: Object.fromEntries(FIELD_KEYS.map((key) => [key, { ok: 0, total: 0 }])),
    materialMissing: 0,
    materialExtra: 0,
    durationMs: 0,
  };
}

function addResultToStats(stats, result) {
  stats.cases += 1;
  if (result.runOk) stats.runOk += 1;
  if (result.crashed) stats.crashed += 1;
  if (result.countOk) stats.countOk += 1;
  if (result.fullOk) stats.fullOk += 1;
  stats.materialMissing += result.materialMissing;
  stats.materialExtra += result.materialExtra;
  stats.durationMs += result.durationMs;
  for (const key of FIELD_KEYS) {
    for (const comparison of result.comparisons) {
      stats.fields[key].total += 1;
      if (comparison.fields[key]) stats.fields[key].ok += 1;
    }
  }
}

export function summarizeResults(results) {
  const total = emptyStats();
  const categories = {};
  for (const result of results) {
    addResultToStats(total, result);
    if (!categories[result.category]) categories[result.category] = emptyStats();
    addResultToStats(categories[result.category], result);
  }
  return { total, categories };
}

function publicStats(stats) {
  const fields = {};
  let fieldOk = 0;
  let fieldTotal = 0;
  for (const key of FIELD_KEYS) {
    const value = stats.fields[key];
    fields[key] = { ok: value.ok, total: value.total, accuracy: percent(value.ok, value.total) };
    fieldOk += value.ok;
    fieldTotal += value.total;
  }
  return {
    cases: stats.cases,
    runOk: stats.runOk,
    runRate: percent(stats.runOk, stats.cases),
    crashed: stats.crashed,
    countOk: stats.countOk,
    countRate: percent(stats.countOk, stats.cases),
    fullOk: stats.fullOk,
    fullRate: percent(stats.fullOk, stats.cases),
    fieldOk,
    fieldTotal,
    fieldAccuracy: percent(fieldOk, fieldTotal),
    fields,
    materialMissing: stats.materialMissing,
    materialExtra: stats.materialExtra,
    durationMs: Number(stats.durationMs.toFixed(3)),
    meanDurationMs: Number((stats.durationMs / Math.max(1, stats.cases)).toFixed(3)),
  };
}

export function evaluateRealCases(cases, options = {}) {
  const iterations = Number.isInteger(options.iterations) ? options.iterations : 20;
  return cases.map((caseItem) => {
    const baseDate = new Date(caseItem.publishedAt);
    if (Number.isNaN(baseDate.getTime())) throw new Error("无效来源日期 " + caseItem.id);
    let actualItems = [];
    let crashed = false;
    let crashMessage = "";
    try {
      actualItems = buildItems(caseItem.text, { publishedAt: baseDate, baseDate });
      if (!Array.isArray(actualItems)) actualItems = [];
    } catch (error) {
      crashed = true;
      crashMessage = error instanceof Error ? error.message : String(error);
    }
    const durations = [];
    if (!crashed) {
      for (let index = 0; index < iterations; index += 1) {
        const start = performance.now();
        buildItems(caseItem.text, { publishedAt: baseDate, baseDate });
        durations.push(performance.now() - start);
      }
      durations.sort((a, b) => a - b);
    }
    const durationMs = durations.length ? durations[Math.floor(durations.length / 2)] : 0;
    const expectedItems = Array.isArray(caseItem.expect) ? caseItem.expect : [];
    const pairs = alignItems(expectedItems, actualItems, baseDate);
    const comparisons = pairs.map((pair) => comparePair(pair, baseDate));
    const countOk = !crashed && expectedItems.length === actualItems.length;
    const materialMissing = comparisons.reduce((sum, comparison) => sum + comparison.materials.missing.length, 0);
    const materialExtra = comparisons.reduce((sum, comparison) => sum + comparison.materials.extra.length, 0);
    const fieldsOk = comparisons.every((comparison) => FIELD_KEYS.every((key) => comparison.fields[key]));
    const fullOk = countOk && fieldsOk && materialMissing === 0 && materialExtra === 0;
    return {
      id: caseItem.id,
      category: caseItem.category || "未分类",
      publishedAt: caseItem.publishedAt,
      runOk: !crashed && actualItems.length > 0,
      crashed,
      crashMessage,
      expectedCount: expectedItems.length,
      actualCount: actualItems.length,
      countOk,
      fullOk,
      durationMs,
      materialMissing,
      materialExtra,
      comparisons,
      privateText: caseItem.text,
      privateExpect: expectedItems,
      privateActual: actualItems,
    };
  });
}

export function buildPublicReport(results, metadata = {}) {
  const summary = summarizeResults(results);
  const total = publicStats(summary.total);
  const lines = [
    "# 真实群通知脱敏回归报告",
    "",
    "## 一、口径与隐私",
    "",
    "- 样本数：" + results.length + " 条，来自用户确认的真实班级群通知 OCR 样本。",
    "- 解析路径：无密钥本地规则；每条以来源日期为相对日期基准。",
    "- 跑通：不抛异常且至少生成一个事项，不等于字段全部正确。",
    "- 字段准确率：事项名、时间类型、日期、时间、地点合并计算；空对空计正确。",
    "- 全字段正确：事项数一致、五字段全对，且材料不漏抽、不误抽。",
    "- 耗时：每条重复本地解析 " + (metadata.iterations || 20) + " 次取中位数，再求和；不包含人工阅读、复制或核对时间。",
    "- 本页只公开编号、类型和聚合结果；原文、姓名、实际事项文本及私有路径不公开。",
    "- 修复后结果属于同批开发样本回归，不冒充独立盲测。",
    "",
    "## 二、总体结果",
    "",
    "| 指标 | 结果 |",
    "| --- | --- |",
    "| 跑通率 | " + total.runOk + "/" + total.cases + "（" + total.runRate + "%） |",
    "| 崩溃数 | " + total.crashed + " |",
    "| 事项数正确率 | " + total.countOk + "/" + total.cases + "（" + total.countRate + "%） |",
    "| 五字段合计准确率 | " + total.fieldOk + "/" + total.fieldTotal + "（" + total.fieldAccuracy + "%） |",
    "| 全字段正确通知 | " + total.fullOk + "/" + total.cases + "（" + total.fullRate + "%） |",
    "| 材料漏抽 / 误抽 | " + total.materialMissing + " / " + total.materialExtra + " 件 |",
    "| 本地解析中位耗时合计 | " + total.durationMs + " 毫秒 |",
    "| 单条平均中位耗时 | " + total.meanDurationMs + " 毫秒 |",
    "",
    "| 字段 | 正确数 / 分母 | 准确率 |",
    "| --- | --- | --- |",
  ];
  const fieldLabels = { name: "事项名", timeType: "时间类型", date: "日期", time: "时间", location: "地点" };
  for (const key of FIELD_KEYS) {
    const field = total.fields[key];
    lines.push("| " + fieldLabels[key] + " | " + field.ok + "/" + field.total + " | " + field.accuracy + "% |");
  }
  if (metadata.baseline) {
    const baseline = metadata.baseline;
    lines.push(
      "",
      "## 三、修复前后对照",
      "",
      "| 指标 | 修复前基线 | 修复后回归 |",
      "| --- | --- | --- |",
      "| 跑通率 | " + baseline.runOk + "/" + baseline.cases + "（" + baseline.runRate + "%） | " + total.runOk + "/" + total.cases + "（" + total.runRate + "%） |",
      "| 五字段合计准确率 | " + baseline.fieldOk + "/" + baseline.fieldTotal + "（" + baseline.fieldAccuracy + "%） | " + total.fieldOk + "/" + total.fieldTotal + "（" + total.fieldAccuracy + "%） |",
      "| 全字段正确通知 | " + baseline.fullOk + "/" + baseline.cases + "（" + baseline.fullRate + "%） | " + total.fullOk + "/" + total.cases + "（" + total.fullRate + "%） |",
      "| 材料漏抽 / 误抽 | " + baseline.materialMissing + " / " + baseline.materialExtra + " 件 | " + total.materialMissing + " / " + total.materialExtra + " 件 |",
      "",
      "> 基线与修复后使用相同样本和人工预期。修复后属于开发集回归，不是独立盲测。材料误抽由 " + baseline.materialExtra + " 件增至 " + total.materialExtra + " 件，不能只看跑通率。",
      "",
      "## 四、匿名样本明细"
    );
  } else {
    lines.push("", "## 三、匿名样本明细");
  }
  lines.push("", "| 编号 | 类型 | 跑通 | 预期 / 实际事项数 | 五字段 | 全字段含材料 |", "| --- | --- | --- | --- | --- | --- |");
  for (const result of results) {
    const fieldOk = result.comparisons.reduce((sum, comparison) => sum + FIELD_KEYS.filter((key) => comparison.fields[key]).length, 0);
    const fieldTotal = result.comparisons.length * FIELD_KEYS.length;
    lines.push("| " + result.id + " | " + result.category + " | " + (result.runOk ? "是" : "否") + " | " + result.expectedCount + " / " + result.actualCount + " | " + fieldOk + "/" + fieldTotal + " | " + (result.fullOk ? "正确" : "有偏差") + " |");
  }
  lines.push("", "## 五、尚未完成的对照", "", "- 五人试用：未执行，不生成反馈结论。", "- 人工耗时对照：未做真人计时，不能计算或宣称耗时下降比例。", "");
  return lines.join("\n");
}

function publicSummary(results, metadata = {}) {
  const summary = summarizeResults(results);
  const categories = {};
  for (const [key, value] of Object.entries(summary.categories)) categories[key] = publicStats(value);
  return {
    schema: "zhiban-real-data-public-summary-v1",
    generatedAt: new Date().toISOString(),
    iterations: metadata.iterations || 20,
    total: publicStats(summary.total),
    categories,
    cases: results.map((result) => ({
      id: result.id,
      category: result.category,
      runOk: result.runOk,
      crashed: result.crashed,
      expectedCount: result.expectedCount,
      actualCount: result.actualCount,
      countOk: result.countOk,
      fullOk: result.fullOk,
      durationMs: Number(result.durationMs.toFixed(3)),
      materialMissing: result.materialMissing,
      materialExtra: result.materialExtra,
      fieldsOk: result.comparisons.reduce((sum, comparison) => sum + FIELD_KEYS.filter((key) => comparison.fields[key]).length, 0),
      fieldsTotal: result.comparisons.length * FIELD_KEYS.length,
    })),
  };
}

function writeFile(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
}

function runCli() {
  const [casesPath, reportPath, summaryPath, privatePath, baselinePath] = process.argv.slice(2);
  if (!casesPath || !reportPath || !summaryPath) {
    throw new Error("用法：node scripts/real-data-eval.mjs 私有样本 公开报告 公开统计 可选私有明细 可选基线统计");
  }
  const cases = JSON.parse(fs.readFileSync(casesPath, "utf8"));
  if (!Array.isArray(cases) || cases.length === 0) throw new Error("私有样本必须是非空数组");
  const baseline = baselinePath
    ? JSON.parse(fs.readFileSync(baselinePath, "utf8")).total
    : null;
  const iterations = 20;
  const results = evaluateRealCases(cases, { iterations });
  writeFile(reportPath, buildPublicReport(results, { iterations, baseline }));
  writeFile(summaryPath, JSON.stringify(publicSummary(results, { iterations }), null, 2) + "\n");
  if (privatePath) writeFile(privatePath, JSON.stringify(results, null, 2) + "\n");
  const total = publicSummary(results, { iterations }).total;
  console.log("REAL_DATA_RUN=" + total.runOk + "/" + total.cases + " RATE=" + total.runRate + "%");
  console.log("REAL_DATA_FIELDS=" + total.fieldOk + "/" + total.fieldTotal + " RATE=" + total.fieldAccuracy + "%");
  console.log("REAL_DATA_FULL=" + total.fullOk + "/" + total.cases + " RATE=" + total.fullRate + "%");
  console.log("REAL_DATA_MATERIALS_MISSING=" + total.materialMissing + " EXTRA=" + total.materialExtra);
  console.log("REAL_DATA_DURATION_MS=" + total.durationMs + " MEAN=" + total.meanDurationMs);
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) runCli();
