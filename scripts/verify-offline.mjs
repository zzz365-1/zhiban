/**
 * 一键顺序运行当前全部离线校验命令，供评委十分钟内复核。
 *
 * 排除需要联网密钥、本地服务或会改写截图的命令：
 * dev、build、start、check:key、export:ics、ui:shot、test:p1p2-browser、test:round8-browser，以及 verify:offline 自身。
 * 纳入清单从 package.json 动态读取，不硬编码条数。
 */
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const EXCLUDE = new Set([
  "dev",
  "build",
  "start",
  "check:key",
  "export:ics",
  "ui:shot",
  "test:p1p2-browser",
  "test:round8-browser",
  "verify:offline",
]);

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const names = Object.keys(pkg.scripts).filter((n) => !EXCLUDE.has(n));
const failed = [];

console.log(`纳入离线校验 ${names.length} 条`);
for (const name of names) {
  const started = Date.now();
  const r = spawnSync("npm", ["run", name], {
    encoding: "utf8",
    stdio: "pipe",
    timeout: 180000,
    shell: process.platform === "win32",
  });
  const ms = Date.now() - started;
  if (r.status === 0) {
    console.log(`PASS ${name} ${ms}ms`);
  } else {
    failed.push(name);
    console.log(`FAIL ${name} ${ms}ms`);
    const tail = String(r.stdout || "").concat(String(r.stderr || "")).trim();
    if (tail) console.log(tail.slice(-800));
  }
}

console.log(
  `VERIFY_OFFLINE pass=${names.length - failed.length}/${names.length} fail=${failed.length}`
);
if (failed.length > 0) {
  console.log("失败命令：" + failed.join(", "));
  process.exit(1);
}
