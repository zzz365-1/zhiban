"use client";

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
    value: "21 / 48",
    label: "独立语料全字段正确",
    note: "48 条独立语料中所有字段全部正确的 21 条",
    cmd: "npm run eval",
  },
];

export default function MetricsPanel() {
  return (
    <section className="mb-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="whitespace-nowrap text-[15px] font-semibold text-[#0F172A]">赛事数据 · 可当场复现</h2>
        <span className="text-[11px] text-slate-400">本地规则路径，无需密钥</span>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {METRICS.map((m) => (
          <div key={m.label} className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
            <div className="whitespace-nowrap text-[19px] font-semibold tabular-nums text-[#2563EB]">{m.value}</div>
            <div className="mt-0.5 text-[12px] font-medium text-slate-700">{m.label}</div>
            <div className="mt-1 text-[10px] leading-snug text-slate-500">{m.note}</div>
            <div className="mt-1 font-mono text-[10px] text-slate-400">{m.cmd}</div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[10px] leading-snug text-slate-400">
        以上为本地规则路径实测，模型路径需使用者自备密钥，不在本评测范围内。
      </p>
    </section>
  );
}
