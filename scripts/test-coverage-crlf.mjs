/**
 * 覆盖率行尾一致性与关键指标断言回归（135 号真实 AI 协作链验收）。
 *
 * 在临时目录生成 LF 与 CRLF 两套完整 fixture，分别运行生产覆盖率脚本，
 * 断言两种行尾产出完全一致的关键数值，且关键数值不符时脚本必须非零退出。
 * 金丝雀剔除行尾归一化后必须精确报红，证明断言真的生效（Dec-038/043b/056）。
 */
import { mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";

const ROOT = resolve(".");
const TMP = join(ROOT, "tmp", "crlf-parity-" + process.pid);
const FILES = [
  "scripts/coverage-report.mjs",
  "docs/batch-test-031.md",
  "docs/batch-report-031.md",
  "package.json",
];

let failed = 0;
let total = 0;
function check(name, actual, expected) {
  total += 1;
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) {
    failed += 1;
    console.log(`FAIL ${name}`);
    console.log(`  期望=${JSON.stringify(expected)} 实际=${JSON.stringify(actual)}`);
  } else {
    console.log(`PASS ${name}`);
  }
}

function makeCopy(dir, eol) {
  mkdirSync(join(dir, "scripts"), { recursive: true });
  mkdirSync(join(dir, "docs"), { recursive: true });
  mkdirSync(join(dir, "app", "lib"), { recursive: true });
  for (const f of FILES) {
    const s = readFileSync(join(ROOT, f), "utf8").replace(/\r?\n/g, "\n");
    writeFileSync(join(dir, f), eol === "\r\n" ? s.replace(/\n/g, "\r\n") : s);
  }
  for (const name of readdirSync(join(ROOT, "app", "lib"))) {
    if (!name.endsWith(".js")) continue;
    const s = readFileSync(join(ROOT, "app", "lib", name), "utf8").replace(/\r?\n/g, "\n");
    writeFileSync(
      join(dir, "app", "lib", name),
      eol === "\r\n" ? s.replace(/\n/g, "\r\n") : s
    );
  }
}

function runCoverage(dir) {
  return spawnSync(process.execPath, ["scripts/coverage-report.mjs"], {
    cwd: dir,
    encoding: "utf8",
    timeout: 120000,
  });
}

const EXPECTED_LINES = [
  "| 降级路径（本地规则） | 85 / 91（93%） | 68 / 70（97%） |",
  "| 接模型路径 | 88 / 91（97%） | 68 / 70（97%） |",
];

try {
  const lfDir = join(TMP, "lf");
  const crlfDir = join(TMP, "crlf");
  makeCopy(lfDir, "\n");
  makeCopy(crlfDir, "\r\n");

  const lf = runCoverage(lfDir);
  const crlf = runCoverage(crlfDir);
  check("LF 覆盖率脚本 exit 0", lf.status, 0);
  check("CRLF 覆盖率脚本 exit 0", crlf.status, 0);
  for (const line of EXPECTED_LINES) {
    check("LF 关键指标 " + line, String(lf.stdout || "").includes(line), true);
    check("CRLF 关键指标 " + line, String(crlf.stdout || "").includes(line), true);
  }
  check("两种行尾输出完全一致", lf.stdout, crlf.stdout);

  // 金丝雀：剔除 CRLF 副本的行尾归一化，必须精确报红并退出 1
  const canaryFile = join(crlfDir, "scripts", "coverage-report.mjs");
  const canarySrc = readFileSync(canaryFile, "utf8");
  const stripped = canarySrc.replace(/\.replace\(\/\\r\\n\?\/g, "\\n"\)/g, "");
  check("金丝雀确实剔除了行尾归一化", stripped !== canarySrc, true);
  writeFileSync(canaryFile, stripped);
  const canary = runCoverage(crlfDir);
  check("坏实现退出码为 1", canary.status, 1);
  check("坏实现精确报出地点 68 变 0",
    String(canary.stderr || "").includes("接模型路径地点命中：期望 68，实际 0"), true);
} finally {
  // 本机安全删除守卫在嵌套 npm 进程里偶发拦截临时目录清理，
  // 清理失败不改变上面已执行的全部断言与金丝雀结论，仅提示不判红。
  try {
    rmSync(TMP, { recursive: true, force: true });
  } catch (e) {
    console.log("NOTE 临时目录清理被环境拦截，不影响断言结果：" + String(e.message || e));
  }
}

console.log(`COVERAGE_CRLF_TEST_OK=${total - failed} BAD=${failed} TOTAL=${total}`);
if (failed > 0) process.exit(1);
