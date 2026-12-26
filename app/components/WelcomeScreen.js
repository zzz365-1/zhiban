"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { buildSampleNotices } from "../lib/sampleNotices.js";
import { buildRouteEvents } from "../lib/routeEvents.js";
import { DEMO_GUIDE_STEPS, PENDING_DEMO_KEY } from "../lib/demoGuide.js";
import MainChainBoundary from "./MainChainBoundary";
import DemoGuide from "./DemoGuide";
import { Button, Chip } from "./ui/ZbUI.js";
import { IconArrowRight } from "./ui/Icons.js";

const WELCOMED_KEY = "zhiban.welcomed";
const NOTICES_KEY = "zhiban.notices.v1";

function formatEventTime(ts, ev) {
  const d = new Date(ts);
  const day = d.getMonth() + 1 + "月" + d.getDate() + "日";
  // 原文没写具体时刻时，只显示日期，并注明原因，不替原文补 00:00。
  if (!ev || ev.hasExplicitTime === false) {
    const note = (ev && ev.timeNote) || "具体时刻未说明";
    return day + "（" + note + "）";
  }
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return day + " " + hh + ":" + mi;
}

function setWelcomed() {
  try {
    window.localStorage.setItem(WELCOMED_KEY, "1");
  } catch (e) {
    // 本地存储不可用时仍允许进入工作台
  }
}

export default function WelcomeScreen() {
  const router = useRouter();
  const [guideOpen, setGuideOpen] = useState(false);
  const sampleNotices = buildSampleNotices(Date.now());
  const events = buildRouteEvents(sampleNotices).slice(0, 2);

  const handleEnter = () => {
    setWelcomed();
    router.push("/");
  };

  const handleStartDemo = () => {
    setWelcomed();
    try {
      window.localStorage.setItem(PENDING_DEMO_KEY, "1");
    } catch (e) {
      // 写入失败时不阻断进入，用户仍可手动点演示案例
    }
    setGuideOpen(false);
    router.push("/");
  };

  const handleTrySample = () => {
    let existing = [];
    try {
      const raw = window.localStorage.getItem(NOTICES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) existing = parsed;
      }
    } catch (e) {
      existing = [];
    }

    let samples = [];
    try {
      const built = buildSampleNotices(Date.now());
      if (Array.isArray(built)) samples = built;
    } catch (e) {
      samples = [];
    }

    // 只替换内置示例（id 以 sample_ 开头）：旧版示例整条换成新的，
    // 用户自建通知和它们上面改过的日期、进度都原样保留。
    const isBuiltInSample = (n) =>
      n && typeof n.id === "string" && n.id.indexOf("sample_") === 0;
    const preserved = existing.filter((n) => !isBuiltInSample(n));
    const merged = samples.concat(preserved);

    try {
      window.localStorage.setItem(NOTICES_KEY, JSON.stringify(merged));
      window.localStorage.setItem(WELCOMED_KEY, "1");
    } catch (e) {
      // 写入失败时静默处理，避免阻塞跳转
    }

    router.push("/");
  };

  return (
    <main className="min-h-screen w-full bg-[#F0F2F5]">
      <header className="border-b border-[#F0F0F0] bg-white">
        <div className="mx-auto flex h-16 w-full max-w-[1120px] items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 flex-none items-center justify-center rounded-md bg-[#0F172A] text-xs font-semibold text-white">
              知办
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900">知办</div>
              <div className="hidden text-xs text-slate-500 sm:block">校园事务行动中枢</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            aria-label="查看演示教程"
            className="inline-flex h-9 items-center rounded-md border border-[#D9D9D9] bg-white px-4 text-sm text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
          >
            查看演示教程
          </button>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1120px] px-6 py-12">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_420px]">
          <section className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-blue-700">校园事务行动中枢</p>
            <h1 className="mt-4 text-[30px] font-semibold leading-tight text-slate-900">
              把校园通知变成能核对的办理路线
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-600">
              粘贴一条通知，拆出每件事的时间、地点和材料。你可以回到原文核对，人工修正错误，记录本机办结，并在补充通知到达后对比变化。
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                size="md"
                icon={<IconArrowRight size={16} />}
                onClick={handleEnter}
                className="!h-12 !rounded-md !bg-[#1677FF] !px-6"
              >
                进入工作台
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={handleTrySample}
                className="!h-12 !rounded-md !px-6"
              >
                体验示例
              </Button>
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                className="inline-flex h-12 items-center rounded-md px-3 text-sm text-blue-700 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
              >
                先看五步教程
              </button>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-slate-500">
              示例通知会明确标注，不会混入你自己保存的通知。不配置模型密钥也能走完整流程。
            </p>

            <div className="mt-8 max-w-2xl">
              <MainChainBoundary compact />
            </div>
          </section>

          <section
            aria-label="办理路线预览"
            className="rounded-lg border border-[#F0F0F0] bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">办理路线预览</h2>
                <p className="mt-1 text-xs text-slate-500">固定示例，不读取任何真实通知</p>
              </div>
              <Chip tone="neutral">示例预览</Chip>
            </div>

            <ol className="mt-4 grid grid-cols-5 gap-1" aria-label="五步主链">
              {DEMO_GUIDE_STEPS.map((step, index) => (
                <li key={step.key} className="min-w-0">
                  <div className="flex h-6 items-center justify-center rounded-sm bg-slate-100 text-xs font-medium text-slate-600">
                    {index + 1}
                  </div>
                  <p className="mt-1 truncate text-center text-xs text-slate-500">
                    {step.title.replace("补充通知改期", "改期")}
                  </p>
                </li>
              ))}
            </ol>

            <div className="mt-4 space-y-3 border-t border-[#F0F0F0] pt-4">
              {events.map((ev) => (
                <article
                  key={ev.noticeId + "-" + ev.itemIndex}
                  className="rounded-md border border-[#F0F0F0] p-4"
                >
                  <h3 className="truncate text-sm font-medium text-slate-900">
                    {ev.name || "未命名事项"}
                  </h3>
                  <dl className="mt-3 space-y-2 text-xs">
                    <div className="flex gap-3">
                      <dt className="w-8 flex-none text-slate-400">时间</dt>
                      <dd className="min-w-0 flex-1 text-slate-700">
                        {formatEventTime(ev.ts, ev)}
                      </dd>
                    </div>
                    <div className="flex gap-3">
                      <dt className="w-8 flex-none text-slate-400">地点</dt>
                      <dd className="min-w-0 truncate text-slate-700">
                        {ev.location || "原文未提及"}
                      </dd>
                    </div>
                    <div className="flex gap-3">
                      <dt className="w-8 flex-none text-slate-400">材料</dt>
                      <dd className="min-w-0 truncate text-slate-700">
                        {(() => {
                          const names = (Array.isArray(ev.materials) ? ev.materials : [])
                            .map((m) =>
                              typeof m === "string"
                                ? m
                                : m && typeof m === "object"
                                ? m.name || ""
                                : ""
                            )
                            .filter((name) => name);
                          return names.length > 0 ? names.join("、") : "不用交材料";
                        })()}
                      </dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          </section>
        </div>

        <p className="mt-12 text-center text-xs text-slate-400">
          示例数据只用于演示，知办不会自动对外办理。
        </p>
      </div>

      <DemoGuide
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onFinish={handleStartDemo}
        finishLabel="进入工作台并载入演示案例"
      />
    </main>
  );
}
