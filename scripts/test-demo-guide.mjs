import {
  DEMO_GUIDE_STEPS,
  getDemoGuideStep,
  normalizeDemoGuideIndex,
} from "../app/lib/demoGuide.js";

const keys = DEMO_GUIDE_STEPS.map((step) => step.key);
const allHaveContent = DEMO_GUIDE_STEPS.every(
  (step) => step.title && step.summary && Array.isArray(step.bullets) && step.bullets.length >= 3
);
const sample = getDemoGuideStep(0).sample;

const cases = [
  ["教程共五步", DEMO_GUIDE_STEPS.length, 5],
  ["步骤顺序正确", keys.join(","), "import,verify,complete,patch,archive"],
  ["每步都有标题说明和三条要点", allHaveContent, true],
  ["第一步提供虚构输入", typeof sample === "string" && sample.includes("校园创新作品说明会"), true],
  ["越界索引回到第一步", normalizeDemoGuideIndex(-3), 0],
  ["超界索引回到最后一步", normalizeDemoGuideIndex(99), 4],
  ["小数索引向下取整", normalizeDemoGuideIndex(2.8), 2],
  ["非法索引不返回空步骤", Boolean(getDemoGuideStep("abc")), true],
  ["教程只提供输入不提供字段答案", DEMO_GUIDE_STEPS.every((step) => !step.expected), true],
  ["坏实现五步变四步必须被拒绝", (DEMO_GUIDE_STEPS.length === 4), false],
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
console.log(`DEMO_GUIDE_OK=${cases.length - failed} BAD=${failed} TOTAL=${cases.length}`);
process.exit(failed ? 1 : 0);
