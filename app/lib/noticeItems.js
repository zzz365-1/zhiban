import { buildDeadlineDate } from "./deadline.js";
import { normalizeMaterials, isLegalTime, locationHasActionWord } from './noticeItems.normalize.js';

// ---------- 语义校验 ----------

export function validateItems(items, text, baseDate = new Date()) {
  const arr = Array.isArray(items) ? items : [];
  const fullText = text == null ? "" : String(text);

  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (!item || typeof item !== "object") continue;

    item._issues = [];
    if (!item.status || typeof item.status !== "object") {
      item.status = {};
    }
    const manual = item._manual === true;

    // ---------- 1) 时间合法性 ----------
    if (item.time != null && item.time !== "") {
      if (!isLegalTime(item.time)) {
        item.status.time = "failed";
        item._issues.push("时间不是合法的二十四小时制：" + item.time);
      }
    }

    // ---------- 2) 日期能否进日历 ----------
    if (item.date != null && item.date !== "") {
      const d = buildDeadlineDate(item.date, item.time, baseDate);
      if (!d) {
        item.status.date = "failed";
        item._issues.push("日期无法进入日历：" + item.date);
      }
    }

    // ---------- 3) 地点是否混进动作词 ----------
    if (item.location) {
      if (locationHasActionWord(item.location)) {
        item.status.location = "failed";
        item._issues.push("地点疑似混入动作词：" + item.location);
      }
    }

    // ---------- 4) 依据核验（手动改过的跳过） ----------
    if (!manual) {
      const fields =
        item.evidence && item.evidence.fields ? item.evidence.fields : {};

      // 时间
      if (item.time != null && item.time !== "") {
        if (!fields.time) {
          item.status.time = "failed";
          item._issues.push("时间在原文中找不到依据");
        } else if (item.status.time === "ok") {
          item.status.time = "ok";
        }
      } else if (item.status.time !== "failed") {
        if (item.status.time !== "not_applicable") {
          item.status.time = "not_mentioned";
        }
      }

      // 日期：pending / failed / ok
      if (item.dateStatus === "pending" || item.status.date === "pending") {
        item.status.date = "pending";
        item.dateStatus = "pending";
      } else if (item.date != null && item.date !== "") {
        if (!fields.date) {
          item.status.date = "failed";
          item._issues.push("日期在原文中找不到依据");
        }
      }

      // 地点
      if (item.location != null && item.location !== "") {
        if (item.status.location !== "failed" && !fields.location) {
          item.status.location = "failed";
          item._issues.push("地点在原文中找不到依据");
        }
      } else if (item.status.location !== "failed") {
        item.status.location = "not_mentioned";
      }

      // 材料
      if (item.kind === "event" || item.kind === "activity") {
        item.status.materials = "not_applicable";
      } else if (Array.isArray(item.materials) && item.materials.length > 0) {
        item.materials = normalizeMaterials(item.materials);
        if (
          item.status.materials !== "failed" &&
          !Array.isArray(fields.materials)
        ) {
          item.status.materials = "failed";
          item._issues.push("材料在原文中找不到依据");
        }
      } else if (item.status.materials !== "failed") {
        item.status.materials = "not_mentioned";
      }

      // 面向对象
      if (item.audience != null && item.audience !== "") {
        if (fullText && fullText.indexOf(item.audience) === -1) {
          item.status.audience = "failed";
          item._issues.push("面向对象在原文中找不到依据");
        }
      } else if (item.status.audience !== "failed") {
        item.status.audience = "not_mentioned";
      }
    }

    // ---------- 5) 汇总 ----------
    item._complete = item._issues.length === 0;
  }

  return arr;
}

export function applyItemPatch(items, patch) {
  const arr = Array.isArray(items) ? items : [];
  if (arr.length === 0) return arr;

  const p = patch && typeof patch === "object" ? patch : {};
  const hasEventDateKey = Object.prototype.hasOwnProperty.call(p, "eventDate");
  const hasEventTimeKey = Object.prototype.hasOwnProperty.call(p, "eventTime");
  const touchesEvent = hasEventDateKey || hasEventTimeKey;

  // 选目标事项
  let target = null;
  if (touchesEvent) {
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].timeType === "start") {
        target = arr[i];
        break;
      }
    }
  } else {
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].timeType === "deadline") {
        target = arr[i];
        break;
      }
    }
  }
  if (!target) target = arr[0];
  if (!target) return arr;

  const isEmptyVal = (v) =>
    v == null || (typeof v === "string" && v.trim() === "");

  if (!target.status || typeof target.status !== "object") {
    target.status = {};
  }

  // 日期类改动
  if (hasEventDateKey || Object.prototype.hasOwnProperty.call(p, "deadline")) {
    const dateVal = touchesEvent ? p.eventDate : p.deadline;
    if (isEmptyVal(dateVal)) {
      target.date = null;
      target.dateText = null;
      target.dateStatus = "not_mentioned";
      target.status.date = "not_mentioned";
    } else {
      const s = String(dateVal).trim();
      target.date = s;
      target.dateText = s;
      target.dateStatus = "ok";
      target.status.date = "ok";
    }
  }

  // 时间类改动
  if (hasEventTimeKey || Object.prototype.hasOwnProperty.call(p, "time")) {
    const timeVal = touchesEvent ? p.eventTime : p.time;
    if (isEmptyVal(timeVal)) {
      target.time = null;
      target.status.time = "not_mentioned";
    } else {
      const s = String(timeVal).trim();
      target.time = s;
      target.status.time = "ok";
    }
  }

  // 地点
  if (Object.prototype.hasOwnProperty.call(p, "location")) {
    if (isEmptyVal(p.location)) {
      target.location = null;
      target.status.location = "not_mentioned";
    } else {
      target.location = String(p.location).trim();
      target.status.location = "ok";
    }
  }

  // 材料
  if (Object.prototype.hasOwnProperty.call(p, "materials")) {
    if (isEmptyVal(p.materials)) {
      target.materials = [];
      target.status.materials =
        target.kind === "event" ? "not_applicable" : "not_mentioned";
    } else {
      target.materials = normalizeMaterials(p.materials);
      target.status.materials =
        target.materials.length > 0 ? "ok" : "not_mentioned";
    }
  }

  // 面向对象
  if (Object.prototype.hasOwnProperty.call(p, "audience")) {
    if (isEmptyVal(p.audience)) {
      target.audience = null;
      target.status.audience = "not_mentioned";
    } else {
      target.audience = String(p.audience).trim();
      target.status.audience = "ok";
    }
  }

  // 手动标记
  target._manual = true;

  // 重新校验
  return validateItems(arr, "");
}

// 对外导出集合与拆分前逐字一致
export { STATUS_LABEL, statusLabel, getNoticeTimeType, splitSentences, classifySentence } from './noticeItems.classify.js';
export { normalizeMaterials, SUGGESTION_SOURCE_SYSTEM } from './noticeItems.normalize.js';
export { buildItems } from './noticeItems.items.js';
