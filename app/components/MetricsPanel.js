"use client";

import { useState } from "react";

// 赛事数据区：展示可当场复现的实测数字。
// 数字来源均为本机 npm run 命令，口径写死在下面，禁止四舍五入或混用口径。
// 这是本地规则路径（无需密钥）的结果，模型路径不在评测范围内。

const METRICS = [
  {
    value: "85 / 91",
    label: "截止日期抽取",
    note: "100 条素材中人工判有日期的 91 条，本地规则抽到 85 条",
    cmd: "npm run coverage",
  },
  {
    value: "68 / 70",
    label: "地点抽取",
    note: "100 条素材中人工判有地点的 70 条，本地规则抽到 68 条",
    cmd: "npm run coverage",
  },
  {
    value: "132 / 0",
    label: "回归断言通过 / 失败",
    note: "第七轮回归 132 条断言全过，另有 2 条金丝雀按预期报差异",
    cmd: "npm run test:round7",
  },
  {
    value: "24 / 48",
    label: "评测语料全字段正确",
    note: "48 条混合评测集：开发调试组 17 / 24，独立评测组 7 / 24。其中 30 条真实群通知开发集另有口径，见下两卡",
    cmd: "npm run eval",
  },
  {
    value: "30 / 30",
    label: "真实群通知跑通",
    note: "30 条真实群通知开发集（不同于上面的 48 条混合评测集）：30 条 OCR 通知均生成事项，属于修复后回归，不等于全字段正确",
    cmd: "D6 脱敏回归报告",
  },
  {
    value: "141 / 160",
    label: "真实样本五字段正确",
    note: "30 条真实群通知开发集（不同于上面的 48 条混合评测集）：五字段合计准确率 88.1%，全字段含材料完全正确 21 / 30，原文不公开",
    cmd: "真实样本脱敏回归报告",
  },
];

export default function MetricsPanel() {
  const [expanded, setExpanded] = useState(false);
  return (
    <section className="mb-4 rounded-xl border border-slate-200 bg-white px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-[#0F172A]">真实验证数据</h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
            48 条混合评测集全字段正确 24 / 48（开发调试组 17 / 24，独立评测组 7 / 24）
          </p>
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="metrics-details"
          onClick={() => setExpanded((value) => !value)}
          className="inline-flex min-h-9 items-center rounded-[8px] border border-slate-200 bg-white px-3 text-[12px] text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
        >
          {expanded ? "收起验证数据" : "查看验证数据"}
        </button>
      </div>
      {expanded ? (
        <div id="metrics-details" className="mt-3">
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="text-[11px] font-medium text-slate-500">赛事数据 · 可当场复现</span>
            <span className="text-[11px] text-slate-400">本地规则路径，无需密钥</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {METRICS.map((m) => (
              <div key={m.label} className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
                <div className="whitespace-nowrap text-[19px] font-semibold tabular-nums text-[#2563EB]">{m.value}</div>
                <div className="mt-0.5 text-[12px] font-medium text-slate-700">{m.label}</div>
                <div className="mt-1 text-[10px] leading-snug text-slate-500">{m.note}</div>
                <div className="mt-1 break-all font-mono text-[10px] text-slate-400">{m.cmd}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[10px] leading-snug text-slate-400">
            以上为本地规则路径实测，模型路径需使用者自备密钥，不在本评测范围内。
          </p>
          <p className="mt-1 text-[10px] leading-snug text-slate-400">
            注：上表含两套不同集合——48 条混合评测集（开发调试 24 + 独立评测 24）与 30 条真实群通知开发集，两组分母不同，不可相加。
          </p>
        </div>
      ) : null}
    </section>
  );
}
