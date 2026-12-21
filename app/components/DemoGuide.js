"use client";

import { useState } from "react";
import { Modal, Button } from "./ui/ZbUI.js";
import { IconArrowRight, IconCheck } from "./ui/Icons.js";
import {
  DEMO_GUIDE_STEPS,
  getDemoGuideStep,
  normalizeDemoGuideIndex,
} from "../lib/demoGuide.js";

export default function DemoGuide({
  open,
  onClose,
  onFinish,
  finishLabel = "完成教程",
}) {
  const [index, setIndex] = useState(0);
  if (!open) return null;

  const current = getDemoGuideStep(index);
  const step = normalizeDemoGuideIndex(index);
  const isLast = step === DEMO_GUIDE_STEPS.length - 1;

  function goTo(next) {
    setIndex(normalizeDemoGuideIndex(next));
  }

  function close() {
    setIndex(0);
    if (onClose) onClose();
  }

  function finish() {
    setIndex(0);
    if (onFinish) onFinish();
    else if (onClose) onClose();
  }

  return (
    <Modal
      open={open}
      title="上手演示"
      width={720}
      onClose={close}
      footer={
        <>
          <button
            type="button"
            onClick={close}
            aria-label="跳过演示教程"
            className="mr-auto inline-flex min-h-9 items-center rounded px-3 text-[13px] text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
          >
            跳过教程
          </button>
          <Button
            variant="secondary"
            size="md"
            disabled={step === 0}
            onClick={() => goTo(step - 1)}
          >
            上一步
          </Button>
          {isLast ? (
            <Button
              variant="primary"
              size="md"
              icon={<IconCheck size={16} />}
              onClick={finish}
              aria-label="完成演示教程"
            >
              {finishLabel}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="md"
              icon={<IconArrowRight size={16} />}
              onClick={() => goTo(step + 1)}
              aria-label="下一步演示"
            >
              下一步
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          {DEMO_GUIDE_STEPS.map((item, itemIndex) => (
            <button
              key={item.key}
              type="button"
              onClick={() => goTo(itemIndex)}
              aria-label={"演示步骤" + (itemIndex + 1)}
              aria-current={itemIndex === step ? "step" : undefined}
              className={[
                "h-1.5 flex-1 rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40",
                itemIndex === step ? "bg-blue-600" : "bg-slate-200",
              ].join(" ")}
            />
          ))}
          <span className="ml-2 flex-none text-xs tabular-nums text-slate-500">
            {step + 1} / {DEMO_GUIDE_STEPS.length}
          </span>
        </div>

        <div>
          <p className="text-xs font-medium text-blue-700">第 {step + 1} 步</p>
          <h3 className="mt-1 text-xl font-semibold text-slate-900">
            {current.title}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {current.summary}
          </p>
        </div>

        <ul className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-4">
          {current.bullets.map((bullet, bulletIndex) => (
            <li
              key={bulletIndex}
              className="flex gap-2 text-[13px] leading-relaxed text-slate-700"
            >
              <span className="mt-0.5 flex h-4 w-4 flex-none items-center justify-center rounded-sm bg-blue-600 text-[10px] font-medium text-white">
                {bulletIndex + 1}
              </span>
              <span>{bullet}</span>
            </li>
          ))}
        </ul>

        {current.sample ? (
          <div className="rounded-md border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">固定虚构案例</p>
            <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-slate-700">
              {current.sample}
            </p>
            <p className="mt-2 text-xs text-slate-400">
              教程只提供输入，解析结果由真实流程生成。
            </p>
          </div>
        ) : null}

        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
          系统只辅助整理、核对和本机留痕，不自动报名、缴费、发送或提交。已办理不是学校受理结果。
        </div>
      </div>
    </Modal>
  );
}
