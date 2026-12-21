import { FIXED_DEMO_CASE } from "./sampleNotices.js";

export const PENDING_DEMO_KEY = "zhiban.pendingDemoCase";

export const DEMO_GUIDE_STEPS = [
  {
    key: "import",
    title: "导入一条通知",
    summary: "把校园通知原文粘贴进来，系统拆成要办的事项。",
    bullets: [
      "点「新增通知」，粘贴原文。",
      "有「明天」或「下周三」时，可填通知发布日期。",
      "点「开始解析」，结果仍由本地规则真实生成。",
    ],
    sample: FIXED_DEMO_CASE.text,
  },
  {
    key: "verify",
    title: "回原文核对",
    summary: "抽取值不是标准答案，点字段就能回到对应原句。",
    bullets: [
      "点日期、地点或材料，查看原文高亮。",
      "「原文未提及」不会自动补成当天。",
      "高风险说法会提示重点核对，但不替你判断。",
    ],
  },
  {
    key: "complete",
    title: "纠正并办理",
    summary: "字段可以人工修正，标记完成前必须确认。",
    bullets: [
      "事项名、日期、时间、地点和材料都能改。",
      "每次修改保留修改前后值与原文依据。",
      "标记完成需三项确认，系统不会代办。",
    ],
  },
  {
    key: "patch",
    title: "补充通知改期",
    summary: "收到改期通知时，由你选择原通知和受影响事项。",
    bullets: [
      "把补充通知作为新通知解析。",
      "对比表列出变化前、变化后和原文依据。",
      "确认后只改目标事项，旧办结证据不丢失。",
    ],
  },
  {
    key: "archive",
    title: "归档与边界",
    summary: "导出清单并刷新回查，但不要把本机记录当外部受理。",
    bullets: [
      "「整理成文字」可导出办结核对清单。",
      "刷新后修改历史、办结证据和改期记录仍在。",
      "对外是否完成，仍以学校或平台原渠道为准。",
    ],
  },
];

export function normalizeDemoGuideIndex(index) {
  const value = Number(index);
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(DEMO_GUIDE_STEPS.length - 1, Math.floor(value)));
}

export function getDemoGuideStep(index) {
  return DEMO_GUIDE_STEPS[normalizeDemoGuideIndex(index)];
}
