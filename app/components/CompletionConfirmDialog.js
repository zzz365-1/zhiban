"use client";

import { Modal, Button } from "./ui/ZbUI.js";
import {
  COMPLETION_ACKS,
  buildCompletionChecklist,
  canConfirmCompletion,
} from "../lib/completionConfirm.js";

export default function CompletionConfirmDialog({
  open,
  item,
  fallbackText = "",
  checks = {},
  onToggleCheck,
  onCancel,
  onConfirm,
}) {
  const checklist = buildCompletionChecklist(item, fallbackText);
  const ready = canConfirmCompletion(checks);

  return (
    <Modal
      open={open}
      title="办理前确认"
      width={640}
      onClose={onCancel}
      footer={
        <>
          <Button variant="secondary" size="md" onClick={onCancel}>
            取消
          </Button>
          <Button
            variant="primary"
            size="md"
            disabled={!ready}
            onClick={onConfirm}
            aria-label="确认已核对并标记完成"
          >
            确认已核对并标记完成
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-[12px] leading-relaxed text-blue-800">
          先核对这条事项，再由你自己决定是否标记完成。知办不会替你办理。
        </p>

        <dl className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[12px]">
          <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2">
            <dt className="text-slate-400">事项</dt>
            <dd className="font-medium text-slate-800">{checklist.name}</dd>
          </div>
          <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2">
            <dt className="text-slate-400">时间</dt>
            <dd className="text-slate-700">{checklist.time}</dd>
          </div>
          <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2">
            <dt className="text-slate-400">地点</dt>
            <dd className="text-slate-700">{checklist.location}</dd>
          </div>
          <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2">
            <dt className="text-slate-400">材料</dt>
            <dd className="text-slate-700">{checklist.materials}</dd>
          </div>
          <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2">
            <dt className="text-slate-400">依据</dt>
            <dd className="break-words text-slate-600">{checklist.evidence}</dd>
          </div>
        </dl>

        <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
          {COMPLETION_ACKS.map((ack, index) => (
            <label
              key={ack.key}
              className="flex min-h-11 cursor-pointer items-start gap-2 text-[13px] leading-relaxed text-amber-900"
            >
              <input
                type="checkbox"
                checked={checks[ack.key] === true}
                aria-label={"办理确认项" + (index + 1)}
                onChange={(event) => onToggleCheck(ack.key, event.target.checked)}
                className="mt-0.5 h-4 w-4 flex-none rounded border-amber-300 text-blue-600 focus:ring-blue-200"
              />
              <span>{ack.label}</span>
            </label>
          ))}
        </div>

        <p className="text-[11px] leading-relaxed text-slate-500">
          {checklist.boundary}
        </p>
        {!ready ? (
          <p className="text-[11px] text-slate-400">
            三项确认全部勾选后，才能写入本机办结记录。
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
