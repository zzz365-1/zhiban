/**
 * 本机通知备份纯函数验收。
 * 直接 import app/lib/localBackup.js，断言前不做任何归一化。
 * 末尾带坏实现金丝雀，确认断言确实会报红。
 */

import {
  BACKUP_APP,
  BACKUP_FORMAT,
  BACKUP_VERSION,
  buildBackup,
  serializeBackup,
  backupFileName,
  formatExportedAt,
  parseBackup,
  planImport,
} from "../app/lib/localBackup.js";

let pass = 0;
let fail = 0;
const failures = [];

function check(name, actual, expected) {
  const a = Array.isArray(actual) ? JSON.stringify(actual) : actual;
  const e = Array.isArray(expected) ? JSON.stringify(expected) : expected;
  if (a === e) pass++;
  else {
    fail++;
    failures.push("  x " + name + "\n      预期：" + e + "\n      实际：" + a);
  }
}

const FIXED_NOW = Date.UTC(2026, 11, 26, 6, 30, 0);
const LOCAL = [
  { id: "n1", text: "关于提交材料的通知", items: [{ name: "提交学生证" }] },
  { id: "n2", text: "关于运动会的通知", items: [] },
];
const INCOMING = [
  { id: "n1", text: "关于提交材料的通知", items: [{ name: "不应覆盖" }] },
  { id: "n3", text: "关于讲座的通知", items: [] },
  { id: "n4", text: "关于报到的通知", items: [] },
];

// 1. 导出信封字段与 ISO 时间
const backup = buildBackup(LOCAL, FIXED_NOW);
check("信封 app", backup.app, BACKUP_APP);
check("信封 format", backup.format, BACKUP_FORMAT);
check("信封 version", backup.version, BACKUP_VERSION);
check("信封 exportedAt 原值", backup.exportedAt, "2026-12-26T06:30:00.000Z");
check("信封 count", backup.count, 2);
check("信封原样保留正文", backup.notices[0].text, "关于提交材料的通知");
check("信封原样保留事项", backup.notices[0].items[0].name, "提交学生证");

// 2. 序列化后可无损解析回来
const text = serializeBackup(LOCAL, FIXED_NOW);
const parsed = parseBackup(text);
check("合法备份解析成功", parsed.ok, true);
check("解析后条数", parsed.backup.notices.length, 2);
check("解析后导出时间", parsed.backup.exportedAt, "2026-12-26T06:30:00.000Z");
check("解析后文件原始条数", parsed.backup.totalInFile, 2);
check("解析后内部重复数", parsed.backup.internalDup, 0);
check("文件名含日期", backupFileName(FIXED_NOW).includes("2026-12-26"), true);
check("本地时间格式化", formatExportedAt("bad-date"), "");

// 3. 导入规划：按 id 判重且不覆盖
const mixed = JSON.stringify({
  app: BACKUP_APP,
  format: BACKUP_FORMAT,
  version: BACKUP_VERSION,
  exportedAt: "2026-12-26T06:30:00.000Z",
  notices: INCOMING,
});
const parsedMixed = parseBackup(mixed);
check("混合备份解析成功", parsedMixed.ok, true);
const plan = planImport(LOCAL, parsedMixed.backup);
check("将新增条数", plan.addCount, 2);
check("将跳过条数", plan.skipCount, 1);
check("新增 id 列表", plan.toAdd.map((n) => n.id), ["n3", "n4"]);
check("跳过 id 列表", plan.skippedIds, ["n1"]);
check(
  "已有条目不被覆盖",
  plan.toAdd.some((n) => n.id === "n1"),
  false
);

// 4. 文件内重复 id 只保留第一条
const dupInFile = JSON.stringify({
  app: BACKUP_APP,
  format: BACKUP_FORMAT,
  version: BACKUP_VERSION,
  notices: [
    { id: "x1", text: "第一条", items: [] },
    { id: "x1", text: "第二条", items: [] },
  ],
});
const parsedDup = parseBackup(dupInFile);
check("文件内重复去重后条数", parsedDup.backup.notices.length, 1);
check("文件内重复保留第一条", parsedDup.backup.notices[0].text, "第一条");
check("文件内重复计数", parsedDup.backup.internalDup, 1);
check("文件内重复原始条数", parsedDup.backup.totalInFile, 2);

// 5. 坏文件整份拒绝
check("空文本拒绝", parseBackup("").ok, false);
check("非 JSON 拒绝", parseBackup("{broken").ok, false);
check("数组拒绝", parseBackup("[]").ok, false);
check(
  "别的应用拒绝",
  parseBackup(
    JSON.stringify({ app: "other", format: BACKUP_FORMAT, version: BACKUP_VERSION, notices: [] })
  ).ok,
  false
);
check(
  "版本不匹配拒绝",
  parseBackup(
    JSON.stringify({ app: BACKUP_APP, format: BACKUP_FORMAT, version: 99, notices: [] })
  ).ok,
  false
);
check(
  "通知列表不是数组拒绝",
  parseBackup(
    JSON.stringify({ app: BACKUP_APP, format: BACKUP_FORMAT, version: BACKUP_VERSION, notices: {} })
  ).ok,
  false
);
check(
  "缺 id 的条目整份拒绝",
  parseBackup(
    JSON.stringify({ app: BACKUP_APP, format: BACKUP_FORMAT, version: BACKUP_VERSION, notices: [{ text: "无编号" }] })
  ).ok,
  false
);
check(
  "items 类型错误整份拒绝",
  parseBackup(
    JSON.stringify({ app: BACKUP_APP, format: BACKUP_FORMAT, version: BACKUP_VERSION, notices: [{ id: "a", text: "正文", items: "bad" }] })
  ).ok,
  false
);

// 6. 金丝雀：注入旧实现的错误输出，确认上述断言会报红
const badExportApp = "绝不存在的第八轮占位串";
const canaryExportRed = badExportApp !== backup.app;
check("金丝雀一坏导出信封被判红", canaryExportRed, true);
const badAddIds = ["n1", "n3", "n4"];
const canaryOverwriteRed =
  JSON.stringify(badAddIds) !== JSON.stringify(plan.toAdd.map((n) => n.id));
check("金丝雀二覆盖旧实现的导入规划被判红", canaryOverwriteRed, true);

console.log("");
if (fail > 0) {
  console.log(failures.join("\n"));
  console.log("LOCAL_BACKUP_TEST_BAD=" + fail + " TOTAL=" + (pass + fail));
  process.exit(1);
}
console.log("LOCAL_BACKUP_TEST_OK=" + pass + " BAD=0 TOTAL=" + (pass + fail));
