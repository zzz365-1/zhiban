"use client";

const MAIN_CHAIN = ["粘贴通知", "整理事项", "回原文核对", "确认办理", "留存记录"];

/**
 * 主链能力边界：系统只辅助整理、核对与本机留痕，不替代官方办理渠道。
 * compact 用于欢迎页和结果区，完整形态用于工作台首屏。
 */
export default function MainChainBoundary({ compact = false }) {
  if (compact) {
    return (
      <section
        aria-label="主链边界声明"
        className="rounded-[10px] border border-amber-200/80 bg-amber-50/70 px-3 py-2.5 text-[11px] leading-relaxed text-amber-900"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <strong className="font-semibold">先核对，再办理</strong>
          <span className="text-amber-700">结果可能漏判误判，请回原文确认。</span>
        </div>
        <p className="mt-1">
          不鉴定通知真伪，不替你做重要性判断或对外办理。已办理只是本机记录，不代表学校或外部平台已受理，实际结果以官方原渠道为准。
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="主链边界声明"
      className="mb-4 rounded-xl border border-amber-200/80 bg-amber-50/60 px-5 py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-3">
          <span className="text-[11px] font-semibold tracking-wide text-amber-700">主链边界</span>
          <h2 className="text-[15px] font-semibold text-[#0F172A]">先核对，再办理</h2>
        </div>
        <span className="text-[11px] text-amber-700">辅助核对与记录，不替代官方渠道</span>
      </div>

      <ol
        className="mt-3 grid grid-cols-3 gap-2 md:grid-cols-5"
        aria-label="校园事务办理主链"
      >
        {MAIN_CHAIN.map((step, index) => (
          <li
            key={step}
            className="flex min-w-0 items-center gap-2 whitespace-nowrap text-[12px] font-medium text-slate-700"
          >
            <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full bg-white text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200">
              {index + 1}
            </span>
            <span>{step}</span>
            {index < MAIN_CHAIN.length - 1 ? (
              <span aria-hidden="true" className="ml-auto text-amber-400">→</span>
            ) : null}
          </li>
        ))}
      </ol>

      <div className="mt-3 grid gap-x-5 gap-y-1 border-t border-amber-200/70 pt-3 text-[11px] leading-relaxed text-slate-600 md:grid-cols-3">
        <p><strong className="font-semibold text-slate-800">系统负责</strong> 整理时间地点材料，提供原文依据与本机办结记录。</p>
        <p><strong className="font-semibold text-slate-800">你来确认</strong> 结果可能漏判误判，重要性与字段正误都需回原文核对。</p>
        <p><strong className="font-semibold text-slate-800">系统不做</strong> 不鉴定真伪，不自动发送、报名、缴费、提交或对外办理。</p>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-amber-800">
        已办理只是本机记录，不代表学校或外部平台已经受理，实际结果以官方原渠道为准。
      </p>
    </section>
  );
}
