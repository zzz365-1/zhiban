"use client";

import { detectNoticeRisks } from "../lib/riskHints.js";

export default function RiskHints({ text = "", onLocate }) {
  const hints = detectNoticeRisks(text);
  if (hints.length === 0) return null;

  return (
    <section className="rounded-lg border border-amber-200 bg-amber-50 p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-amber-900">建议重点核对</h3>
        <span className="rounded bg-white px-1.5 py-0.5 text-[10px] text-amber-700">
          共 {hints.length} 处
        </span>
      </div>
      <ul className="mt-2 space-y-2">
        {hints.map((hint, index) => (
          <li
            key={hint.kind}
            className="rounded-md border border-amber-100 bg-white/70 px-2 py-2 text-[12px] leading-relaxed text-amber-900"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                {hint.label}
              </span>
              <span className="text-amber-800">原文片段：{hint.quote}</span>
              {onLocate ? (
                <button
                  type="button"
                  onClick={() => onLocate(hint.quote)}
                  aria-label={"定位风险依据" + (index + 1)}
                  className="ml-auto inline-flex min-h-8 items-center rounded px-2 text-[11px] text-blue-700 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                >
                  回原文
                </button>
              ) : null}
            </div>
            <p className="mt-1 text-amber-800">{hint.message}</p>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] leading-relaxed text-amber-800">
        这些只是提醒，不是系统已核实的结果。最终以官方原渠道为准。
      </p>
    </section>
  );
}
