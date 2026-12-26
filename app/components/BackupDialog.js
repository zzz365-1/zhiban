"use client";

import { useState, useRef } from "react";
import {
  serializeBackup,
  backupFileName,
  parseBackup,
  planImport,
  formatExportedAt,
} from "../lib/localBackup.js";

// 备份与恢复弹窗：
// - 导出：把当前所有通知下载成一个 json 文件（点击即导，不再二次确认）
// - 导入：选文件 → 校验 → 告诉用户将新增几条、跳过几条 → 确认后才写入
export default function BackupDialog({
  open,
  notices,
  onClose,
  onExport,
  onImport,
}) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(null);
  // pending: { backup, plan, fileName }
  const [reading, setReading] = useState(false);
  const fileInputRef = useRef(null);

  if (!open) return null;

  const existingCount = Array.isArray(notices) ? notices.length : 0;

  function resetTransient() {
    setError("");
    setPending(null);
    setReading(false);
  }

  function handleClose() {
    resetTransient();
    if (fileInputRef.current) fileInputRef.current.value = "";
    onClose();
  }

  function handleExportClick() {
    // 导出是一次新的操作：先把上一次的坏文件提示和导入预览清掉，
    // 免得旧错误挂在新操作旁边，看着像导出也失败了。
    setError("");
    setPending(null);
    try {
      const now = Date.now();
      const text = serializeBackup(notices, now);
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = backupFileName(now);
      // 不真正插入 DOM 也能触发下载；部分浏览器需要 append 后点击再移除，稳妥起见都做
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 0);
      if (typeof onExport === "function") onExport({ count: existingCount });
    } catch (e) {
      setError("导出失败：" + String(e && e.message ? e.message : e));
    }
  }

  function handleFileChange(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    resetTransient();
    setReading(true);
    const reader = new FileReader();
    reader.onload = () => {
      setReading(false);
      const raw = typeof reader.result === "string" ? reader.result : "";
      const parsed = parseBackup(raw);
      if (!parsed.ok) {
        setError(parsed.error);
        // 清掉 input 的值，允许用户重新选同一个文件（选错后改文件内容再选）
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }
      const plan = planImport(notices, parsed.backup);
      setPending({
        fileName: file.name,
        backup: parsed.backup,
        plan,
      });
    };
    reader.onerror = () => {
      setReading(false);
      setError("读取文件失败，请重新选择文件。");
      if (fileInputRef.current) fileInputRef.current.value = "";
    };
    reader.readAsText(file);
  }

  function handleConfirmImport() {
    if (!pending) return;
    const toAdd = pending.plan.toAdd;
    // 交给上层写入，写入后由上层决定是否关闭
    onImport(toAdd);
    resetTransient();
    if (fileInputRef.current) fileInputRef.current.value = "";
    onClose();
  }

  function handleCancelImport() {
    resetTransient();
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="备份与恢复"
        className="flex max-h-[85vh] w-full max-w-[520px] flex-col overflow-hidden rounded-[14px] bg-white shadow-xl"
      >
        <div className="flex flex-none items-center justify-between border-b border-[#E2E8F0] px-5 py-3">
          <div className="text-[15px] font-semibold text-[#0F172A]">
            备份与恢复
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="关闭"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#64748B] hover:bg-slate-100"
          >
            ×
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 text-[13px] text-[#334155]">
          <p className="text-[12px] text-[#64748B]">
            通知只存在这台电脑的浏览器里。导出一个文件存起来，以后可以再选回来恢复；数据不会上传到任何地方。
          </p>

          {/* 导出区 */}
          <div className="mt-4 rounded-[10px] border border-[#E2E8F0] p-4">
            <div className="text-[13px] font-medium text-[#0F172A]">
              导出备份
            </div>
            <div className="mt-1 text-[12px] text-[#64748B]">
              当前本机共有 {existingCount} 条通知，将完整导出（含解析结果和修正记录）。
            </div>
            <button
              type="button"
              onClick={handleExportClick}
              disabled={existingCount === 0}
              className="mt-3 inline-flex h-9 items-center rounded-[10px] border border-blue-200 bg-blue-50 px-3 text-[13px] font-medium text-blue-700 transition-colors duration-200 ease-out hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 motion-reduce:transition-none"
            >
              导出为文件
            </button>
            {existingCount === 0 && (
              <div className="mt-2 text-[12px] text-[#94A3B8]">
                还没有通知可导出。
              </div>
            )}
          </div>

          {/* 导入区 */}
          <div className="mt-4 rounded-[10px] border border-[#E2E8F0] p-4">
            <div className="text-[13px] font-medium text-[#0F172A]">
              从备份文件恢复
            </div>
            <div className="mt-1 text-[12px] text-[#64748B]">
              选一个之前导出的文件。已有的通知不会被覆盖，只会新增。
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="mt-3 block w-full text-[12px] text-[#334155] file:mr-3 file:inline-flex file:h-9 file:cursor-pointer file:items-center file:rounded-[10px] file:border file:border-[#E2E8F0] file:bg-white file:px-3 file:text-[13px] file:text-[#0F172A] hover:file:bg-slate-50"
            />
            {reading && (
              <div className="mt-2 text-[12px] text-[#64748B]">
                正在读取文件…
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]"
            >
              {error}
            </div>
          )}

          {pending && (
            <div className="mt-4 rounded-[10px] border border-[#BFDBFE] bg-[#EFF6FF] p-4">
              <div className="text-[13px] font-medium text-[#0F172A]">
                导入预览
              </div>
              <div className="mt-2 space-y-1 text-[12px] text-[#334155]">
                <div>文件名：{pending.fileName}</div>
                {pending.backup.exportedAt && (
                  <div>
                    导出时间：{formatExportedAt(pending.backup.exportedAt)}
                  </div>
                )}
                <div>文件里共 {pending.plan.totalInFile} 条通知</div>
                {pending.backup.internalDup > 0 && (
                  <div className="text-[#92400E]">
                    文件内有 {pending.backup.internalDup} 条重复 id，已只保留第一条
                  </div>
                )}
                <div className="font-medium text-[#1D4ED8]">
                  将新增 {pending.plan.addCount} 条
                </div>
                {pending.plan.skipCount > 0 && (
                  <div className="text-[#64748B]">
                    已有 {pending.plan.skipCount} 条将被跳过（不覆盖）
                  </div>
                )}
                {pending.plan.addCount === 0 && (
                  <div className="text-[#92400E]">
                    没有可新增的通知，确认导入不会改变任何数据。
                  </div>
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="inline-flex h-9 items-center rounded-[10px] bg-blue-600 px-3 text-[13px] font-medium text-white transition-colors duration-200 ease-out hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 motion-reduce:transition-none"
                >
                  确认导入
                </button>
                <button
                  type="button"
                  onClick={handleCancelImport}
                  className="inline-flex h-9 items-center rounded-[10px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#0F172A] transition-colors duration-200 ease-out hover:bg-slate-50 motion-reduce:transition-none"
                >
                  取消
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
