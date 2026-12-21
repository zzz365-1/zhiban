"use client";

import { useState, useEffect, useRef } from "react";
import { statusLabel } from "../lib/noticeItems.js";
import { NO_TIME_NOTE } from "../lib/deadline.js";
import { materialNames, normalizeCorrectionValue } from "../lib/correction.js";

const PROGRESS_OPTIONS = [
  { value: "待办理", label: "待办理" },
  { value: "已办理", label: "已办理" },
  { value: "无需办理", label: "无需办理" },
];

// 字段状态里哪些要算作需要注意。
// 待确认是原文写了但缺发布日期算不出来，比如明天和下周三。
// 有问题是指算出来的值不合法，比如不是合法时刻。
// 原文压根没写的不算，那是原文未提及，不挂待确认。
function isAttentionStatus(s) {
  return s === "pending" || s === "failed";
}

function anyFieldNeedsAttention(item) {
  const status = item.status || {};
  return Object.keys(status).some((k) => isAttentionStatus(status[k]));
}

// 取某个字段的依据原句，只认字段级手动标记，没改过的字段照常显示
function fieldQuote(fields, key, manualFields) {
  if (manualFields && manualFields[key]) return "";
  const f = fields && fields[key];
  if (!f) return "";
  return f.quote || "";
}

function StatusTag({ status }) {
  const text = statusLabel(status);
  if (!text) return null;
  const cls =
    status === "failed"
      ? "bg-red-50 text-red-600"
      : status === "pending"
      ? "bg-amber-50 text-amber-600"
      : status === "not_applicable"
      ? "bg-slate-100 text-slate-400"
      : "bg-slate-100 text-slate-500";
  return (
    <span className={`ml-1 rounded px-1 py-0.5 text-[10px] ${cls}`}>
      {text}
    </span>
  );
}

function ManualTag({ show }) {
  if (!show) return null;
  return (
    <span className="ml-1 rounded bg-emerald-50 px-1 py-0.5 text-[10px] text-emerald-700">
      人工修正
    </span>
  );
}

function FieldLine({
  index,
  value,
  evidence,
  onLocate,
  status,
  emptyLabel,
  fieldKey,
  quote,
  onEditField,
  manual = false,
}) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  const empty = value === null || value === undefined || value === "";
  const text = empty
    ? emptyLabel || "原文未提及"
    : Array.isArray(value)
    ? value.join("、")
    : String(value);

  const hasSpan = !empty && evidence && typeof evidence.start === "number";

  function handleTextClick() {
    if (hasSpan && onLocate) {
      onLocate({ start: evidence.start, end: evidence.end });
      if (quote) setExpanded((e) => !e);
    }
  }

  function startEdit() {
    setEditing(true);
    setDraft(empty ? "" : text);
    setError("");
  }

  function cancelEdit() {
    setEditing(false);
    setDraft("");
    setError("");
  }

  function commitEdit() {
    const normalized = normalizeCorrectionValue(fieldKey, draft);
    if (!normalized.ok) {
      setError(normalized.error);
      return;
    }
    if (onEditField) onEditField(index, fieldKey, normalized.value);
    setEditing(false);
    setError("");
  }

  if (editing) {
    const fieldLabel = fieldKey === "name" ? "名称" : fieldKey === "location" ? "地点" : fieldKey;
    return (
      <span className="inline-flex max-w-full flex-col items-start gap-1">
        <span className="inline-flex max-w-full items-center gap-1">
          <input
            type="text"
            value={draft}
            autoFocus
            aria-label={"事项" + (index + 1) + fieldLabel + "输入"}
            aria-invalid={error ? "true" : undefined}
            onChange={(e) => { setDraft(e.target.value); setError(""); }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitEdit();
              } else if (e.key === "Escape") {
                e.preventDefault();
                cancelEdit();
              }
            }}
            className="w-56 max-w-full rounded border border-blue-300 px-2 py-1.5 text-xs outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
          />
          <button
            type="button"
            onClick={commitEdit}
            title="保存"
            aria-label={"保存事项" + (index + 1) + fieldLabel}
            className="inline-flex h-8 w-8 items-center justify-center rounded text-green-600 hover:bg-green-50 hover:text-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
          >
            ✓
          </button>
          <button
            type="button"
            onClick={cancelEdit}
            title="取消"
            aria-label={"取消事项" + (index + 1) + fieldLabel}
            className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-400 hover:bg-slate-50 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
          >
            ×
          </button>
        </span>
        {error ? <span className="text-[11px] text-red-600">{error}</span> : null}
      </span>
    );
  }

  return (
    <>
      <span
        onClick={handleTextClick}
        className={
          hasSpan
            ? "cursor-pointer underline decoration-dotted underline-offset-2 hover:opacity-80"
            : empty
            ? "text-slate-400"
            : ""
        }
        title={hasSpan ? "跳转到原文" : undefined}
      >
        {text}
      </span>
      <StatusTag status={status} />
      <ManualTag show={manual} />
      {onEditField && (
        <button
          type="button"
          onClick={startEdit}
          aria-label={"修改事项" + (index + 1) + (fieldKey === "name" ? "名称" : fieldKey === "location" ? "地点" : fieldKey)}
          className="ml-1 inline-flex min-h-8 items-center rounded px-2 text-[11px] text-blue-600 hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
        >
          修改
        </button>
      )}
      {expanded && quote && (
        <div className="mt-1 rounded bg-slate-50 px-1.5 py-1 text-[11px] leading-relaxed text-slate-500">
          依据：{quote}
        </div>
      )}
    </>
  );
}

function TimeHeadline({
  index,
  item,
  fields,
  status,
  onLocate,
  onEditField,
  manualFields,
}) {
  const [expanded, setExpanded] = useState(false);
  const [editingField, setEditingField] = useState(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  const userEndTime =
    item.endTimeSource === "user" && item.endTime ? item.endTime : "";
  const parts = [];
  if (item.timeTypeLabel) parts.push(item.timeTypeLabel);
  if (item.date) parts.push(item.date);
  if (item.time) parts.push(item.time);
  if (!item.time && item.date) parts.push(NO_TIME_NOTE);
  if (userEndTime) parts.push("至");

  const span =
    (!manualFields?.date && fields.date && typeof fields.date.start === "number" && fields.date) ||
    (!manualFields?.time && fields.time && typeof fields.time.start === "number" && fields.time) ||
    null;
  const quote =
    fieldQuote(fields, "date", manualFields) ||
    fieldQuote(fields, "time", manualFields);
  const tagStatus =
    item.date || item.time
      ? status.date === "failed" || status.time === "failed"
        ? "failed"
        : status.date === "pending" || status.time === "pending"
        ? "pending"
        : null
      : status.date || status.time;

  function startEdit(fieldKey) {
    setEditingField(fieldKey);
    setDraft(item[fieldKey] ? String(item[fieldKey]) : "");
    setError("");
  }

  function cancelEdit() {
    setEditingField(null);
    setDraft("");
    setError("");
  }

  function commitEdit() {
    const normalized = normalizeCorrectionValue(editingField, draft);
    if (!normalized.ok) {
      setError(normalized.error);
      return;
    }
    if (onEditField) onEditField(index, editingField, normalized.value);
    cancelEdit();
  }

  if (editingField) {
    const label = editingField === "date" ? "日期" : "时间";
    return (
      <span className="inline-flex max-w-full flex-col items-start gap-1">
        <span className="inline-flex max-w-full items-center gap-1">
          <input
            type="text"
            value={draft}
            autoFocus
            aria-label={"事项" + (index + 1) + label + "输入"}
            aria-invalid={error ? "true" : undefined}
            placeholder={editingField === "date" ? "如 2027年1月12日" : "如 15:00"}
            onChange={(e) => { setDraft(e.target.value); setError(""); }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitEdit();
              } else if (e.key === "Escape") {
                e.preventDefault();
                cancelEdit();
              }
            }}
            className="w-48 max-w-full rounded border border-blue-300 px-2 py-1.5 text-xs outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
          />
          <button
            type="button"
            onClick={commitEdit}
            aria-label={"保存事项" + (index + 1) + label}
            className="inline-flex h-8 w-8 items-center justify-center rounded text-green-600 hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
          >
            ✓
          </button>
          <button
            type="button"
            onClick={cancelEdit}
            aria-label={"取消事项" + (index + 1) + label}
            className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
          >
            ×
          </button>
        </span>
        {error ? <span className="text-[11px] text-red-600">{error}</span> : null}
      </span>
    );
  }

  return (
    <>
      <span
        onClick={() => {
          if (span && onLocate) {
            onLocate({ start: span.start, end: span.end });
            if (quote) setExpanded((value) => !value);
          }
        }}
        className={span ? "cursor-pointer underline decoration-dotted underline-offset-2 hover:opacity-80" : parts.length === 0 ? "text-slate-400" : ""}
        title={span ? "跳转到原文" : undefined}
      >
        {parts.length > 0 ? parts.join(" ") : "原文未提及"}
      </span>
      {userEndTime ? (
        <span className="ml-1 rounded bg-slate-100 px-1 py-0.5 text-[10px] font-normal text-slate-500">
          自行补充 {userEndTime}
        </span>
      ) : null}
      <StatusTag status={tagStatus} />
      <ManualTag show={Boolean(manualFields?.date || manualFields?.time)} />
      {onEditField ? (
        <span className="ml-1 inline-flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => startEdit("date")}
            aria-label={"修改事项" + (index + 1) + "日期"}
            className="inline-flex min-h-8 items-center rounded px-2 text-[11px] text-blue-600 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
          >
            改日期
          </button>
          <button
            type="button"
            onClick={() => startEdit("time")}
            aria-label={"修改事项" + (index + 1) + "时间"}
            className="inline-flex min-h-8 items-center rounded px-2 text-[11px] text-blue-600 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
          >
            改时间
          </button>
        </span>
      ) : null}
      {expanded && quote ? (
        <span className="mt-1 block rounded bg-slate-50 px-1.5 py-1 text-[11px] leading-relaxed text-slate-500">
          依据：{quote}
        </span>
      ) : null}
    </>
  );
}

function locationHeadline(item, fields, status, onLocate) {
  if (item.location) {
    return {
      text: item.location,
      empty: false,
      evidence: fields.location,
      status: status.location,
    };
  }
  // 没地点，退到“办理入口”类说法
  const entry =
    (Array.isArray(item.materials) && item.materials.length > 0
      ? "见通知说明的办理入口"
      : null) || "原文未提及办理入口";
  return { text: entry, empty: true, evidence: null, status: status.location };
}

function MaterialChecklist({ materials, onChange, justReadyKey, index }) {
  return (
    <ul className="mt-1 space-y-1">
      {materials.map((m, i) => {
        const checked = Boolean(m && m.ready);
        const key = String(index) + "-" + String(i);
        return (
          <li key={i}>
            <label className="flex min-h-9 cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => onChange(i, e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-200"
              />
              <span className={checked ? "text-slate-400 line-through" : ""}>
                {m && m.name ? m.name : "未命名材料"}
              </span>
              {justReadyKey === key && (
                <span className="zb-fade-in text-[11px] text-green-600">
                  已准备
                </span>
              )}
            </label>
          </li>
        );
      })}
    </ul>
  );
}

export default function ItemsPanel({
  items,
  onProgressChange,
  onLocate,
  manual,
  onMaterialToggle,
  onCompleteToggle,
  onEditField,
}) {
  // 最近一次刚被勾上的材料标识，事项序号加材料序号，用于短暂显示已准备
  const [justReadyKey, setJustReadyKey] = useState(null);
  const [materialEditingIndex, setMaterialEditingIndex] = useState(null);
  const [materialDraft, setMaterialDraft] = useState("");
  const [materialError, setMaterialError] = useState("");
  const readyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (readyTimerRef.current) clearTimeout(readyTimerRef.current);
    };
  }, []);

  function flashReady(key) {
    if (readyTimerRef.current) clearTimeout(readyTimerRef.current);
    setJustReadyKey(key);
    readyTimerRef.current = setTimeout(() => {
      setJustReadyKey(null);
      readyTimerRef.current = null;
    }, 1200);
  }

  function startMaterialEdit(index, materials) {
    setMaterialEditingIndex(index);
    setMaterialDraft(materialNames(materials).join("、"));
    setMaterialError("");
  }

  function cancelMaterialEdit() {
    setMaterialEditingIndex(null);
    setMaterialDraft("");
    setMaterialError("");
  }

  function commitMaterialEdit(index) {
    const normalized = normalizeCorrectionValue("materials", materialDraft);
    if (!normalized.ok) {
      setMaterialError(normalized.error);
      return;
    }
    if (onEditField) onEditField(index, "materials", normalized.value);
    cancelMaterialEdit();
  }

  if (!items || items.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-sm text-slate-400">
        这条通知里没有拆出具体事项。
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {manual && <p className="text-[11px] text-green-600">事项已手动调整。</p>}
      <div className="relative">
        {/* 左侧竖线：串起所有卡片，不画箭头 */}
        <div className="absolute left-[5px] top-1 bottom-1 w-px bg-slate-200" />
        <ul className="space-y-3">
          {items.map((item, index) => {
            const fields = item.evidence?.fields || {};
            const status = item.status || {};
            const materials = Array.isArray(item.materials) ? item.materials : [];
            const suggestions = Array.isArray(item.suggestions)
              ? item.suggestions
              : [];
            const hasMaterials = materials.length > 0;
            const progress = item.progress || "待办理";
            const done = progress === "已办理";

            const loc = locationHeadline(item, fields, status, onLocate);

            return (
              <li
                key={index}
                className="zb-enter relative pl-5"
                style={{ animationDelay: Math.min(index, 4) * 80 + "ms" }}
              >
                {/* 节点圆点 */}
                <span className="absolute left-0 top-2 h-2.5 w-2.5 rounded-full border-2 border-white bg-blue-500 shadow ring-1 ring-blue-200" />

                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  {/* 第一显眼：事项名称 */}
                  <h3 className="text-base font-semibold leading-snug text-slate-900">
                    <FieldLine
                      index={index}
                      value={item.name}
                      evidence={fields.name}
                      onLocate={onLocate}
                      emptyLabel="未命名事项"
                      fieldKey="name"
                      quote={fieldQuote(fields, "name", item._manualFields)}
                      onEditField={onEditField}
                      manual={Boolean(item._manualFields?.name)}
                    />
                    {anyFieldNeedsAttention(item) && (
                      <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 align-middle text-[10px] font-medium text-amber-700">
                        待确认
                      </span>
                    )}
                  </h3>

                  {/* 第二显眼：时间行 */}
                  <p className="mt-1 text-sm font-medium text-blue-700">
                    <TimeHeadline
                      index={index}
                      item={item}
                      fields={fields}
                      status={status}
                      onLocate={onLocate}
                      onEditField={onEditField}
                      manualFields={item._manualFields}
                    />
                  </p>

                  {/* 地点行 */}
                  <p className="mt-1 text-xs text-slate-600">
                    <span className="mr-1 text-slate-400">地点</span>
                    <FieldLine
                      index={index}
                      value={loc.empty ? null : loc.text}
                      evidence={loc.evidence}
                      onLocate={onLocate}
                      status={loc.status}
                      emptyLabel={loc.text}
                      fieldKey="location"
                      quote={fieldQuote(fields, "location", item._manualFields)}
                      onEditField={onEditField}
                      manual={Boolean(item._manualFields?.location)}
                    />
                  </p>

                  {/* 材料区：抽取值可以人工纠正，同名材料保留准备状态 */}
                  <div className="mt-2 border-t border-slate-100 pt-2">
                    <div className="flex min-h-8 items-center gap-1">
                      <p className="text-[11px] font-medium text-slate-500">通知要求</p>
                      <StatusTag status={status.materials} />
                      <ManualTag show={Boolean(item._manualFields?.materials)} />
                      {onEditField && materialEditingIndex !== index ? (
                        <button
                          type="button"
                          onClick={() => startMaterialEdit(index, materials)}
                          aria-label={"修改事项" + (index + 1) + "材料"}
                          className="ml-1 inline-flex min-h-8 items-center rounded px-2 text-[11px] text-blue-600 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                        >
                          修改材料
                        </button>
                      ) : null}
                    </div>
                    {materialEditingIndex === index ? (
                      <div className="mt-1">
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={materialDraft}
                            autoFocus
                            aria-label={"事项" + (index + 1) + "材料输入"}
                            placeholder="多项材料用顿号分隔"
                            onChange={(e) => { setMaterialDraft(e.target.value); setMaterialError(""); }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                commitMaterialEdit(index);
                              } else if (e.key === "Escape") {
                                e.preventDefault();
                                cancelMaterialEdit();
                              }
                            }}
                            className="min-w-0 flex-1 rounded border border-blue-300 px-2 py-1.5 text-xs outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                          />
                          <button
                            type="button"
                            onClick={() => commitMaterialEdit(index)}
                            aria-label={"保存事项" + (index + 1) + "材料"}
                            className="inline-flex h-8 w-8 items-center justify-center rounded text-green-600 hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                          >
                            ✓
                          </button>
                          <button
                            type="button"
                            onClick={cancelMaterialEdit}
                            aria-label={"取消事项" + (index + 1) + "材料"}
                            className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                          >
                            ×
                          </button>
                        </div>
                        {materialError ? <p className="mt-1 text-[11px] text-red-600">{materialError}</p> : null}
                      </div>
                    ) : hasMaterials ? (
                      <MaterialChecklist
                        materials={materials}
                        onChange={(mi, ready) => {
                          if (onMaterialToggle) onMaterialToggle(index, mi, ready);
                          const key = String(index) + "-" + String(mi);
                          if (ready) flashReady(key);
                          else if (justReadyKey === key) setJustReadyKey(null);
                        }}
                        justReadyKey={justReadyKey}
                        index={index}
                      />
                    ) : (
                      <p className="mt-1 text-xs text-slate-400">这类事不用交材料</p>
                    )}
                  </div>

                  {/* 建议区：系统建议，不是通知要求 */}
                  {suggestions.length > 0 && (
                    <div className="mt-3 rounded-md bg-slate-50 p-2">
                      <p className="text-[11px] font-semibold text-slate-500">
                        系统建议不是通知里的要求
                      </p>
                      <ul className="mt-1 space-y-1">
                        {suggestions.map((s, si) => (
                          <li
                            key={si}
                            className="flex items-start gap-1.5 text-xs text-slate-600"
                          >
                            <span className="mt-0.5 shrink-0 rounded bg-amber-50 px-1 py-0.5 text-[10px] text-amber-600">
                              系统建议
                            </span>
                            <span>{typeof s === "string" ? s : s && s.text}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* 办理状态：主按钮完成/撤销，附无需办理入口 */}
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (onCompleteToggle) {
                          onCompleteToggle(index, done ? "待办理" : "已办理");
                        } else if (onProgressChange) {
                          onProgressChange(index, done ? "待办理" : "已办理");
                        }
                      }}
                      className={`min-h-9 rounded-md px-3 py-1.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                        done
                          ? "bg-green-600 text-white hover:bg-green-700"
                          : "bg-blue-600 text-white hover:bg-blue-700"
                      }`}
                    >
                      {done ? "撤销完成" : "标记完成"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next =
                          progress === "无需办理" ? "待办理" : "无需办理";
                        if (onCompleteToggle) onCompleteToggle(index, next);
                        else if (onProgressChange) onProgressChange(index, next);
                      }}
                      className={`min-h-9 rounded-md px-3 py-1.5 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                        progress === "无需办理"
                          ? "border border-slate-300 bg-slate-100 text-slate-600"
                          : "border border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                      }`}
                    >
                      {progress === "无需办理" ? "取消无需办理" : "无需办理"}
                    </button>
                  </div>

                  {Array.isArray(item._issues) && item._issues.length > 0 && (
                    <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px] text-amber-600">
                      {item._issues.map((issue, i) => (
                        <li key={i}>
                          {typeof issue === "string" ? issue : issue.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
