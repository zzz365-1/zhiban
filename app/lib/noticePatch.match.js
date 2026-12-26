// 由 app/lib/noticePatch.js 机械搬迁而来，逻辑与原文一致。
import { PENDING_WORDS } from './noticePatch.extract.js';

export function firstPendingWord(text) {
  for (let i = 0; i < PENDING_WORDS.length; i++) {
    if (text.indexOf(PENDING_WORDS[i]) !== -1) return PENDING_WORDS[i];
  }
  return "";
}

// ---------- 补充通知落地：匹配 / 对比 / 应用 ----------

// 深拷贝一个事项：材料逐项复制，_issues 数组也复制
function cloneNoticeItem(item) {
  const src = item == null ? {} : item;
  const copy = {};
  const keys = Object.keys(src);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k === "materials") {
      const mats = Array.isArray(src.materials) ? src.materials : [];
      const newMats = [];
      for (let j = 0; j < mats.length; j++) {
        const m = mats[j] == null ? {} : mats[j];
        newMats.push({
          name: m.name == null ? "" : m.name,
          ready: m.ready === true,
        });
      }
      copy.materials = newMats;
    } else if (k === "_issues") {
      copy._issues = Array.isArray(src._issues) ? src._issues.slice() : [];
    } else if (Array.isArray(src[k])) {
      copy[k] = src[k].slice();
    } else {
      copy[k] = src[k];
    }
  }
  if (!Array.isArray(copy.materials)) copy.materials = [];
  return copy;
}

function patchTargetText(item) {
  return String(item && item.name != null ? item.name : "");
}

// 变更字段名 -> 中文说法
const FIELD_LABELS = {
  date: "日期",
  time: "时间",
  location: "地点",
  materials: "材料",
  cancel: "取消",
};

function fieldLabel(field) {
  return FIELD_LABELS[field] != null ? FIELD_LABELS[field] : String(field);
}

// 值转成给人看的字符串；materials 是数组
function valueToText(v) {
  if (v == null) return "";
  if (Array.isArray(v)) {
    const names = [];
    for (let i = 0; i < v.length; i++) {
      const m = v[i];
      names.push(m != null && m.name != null ? m.name : String(m));
    }
    return names.join("、");
  }
  return String(v);
}

export function matchPatchTarget(items, patch) {
  const list = Array.isArray(items) ? items : [];
  const hint = patch && patch.targetHint != null ? String(patch.targetHint) : "";
  const indexes = [];
  if (hint) {
    for (let i = 0; i < list.length; i++) {
      if (patchTargetText(list[i]).indexOf(hint) !== -1) indexes.push(i);
    }
  }
  return {
    indexes: indexes,
    needPick: indexes.length !== 1,
  };
}

export function buildPatchReview(items, patch, indexes) {
  const list = Array.isArray(items) ? items : [];
  const idxList = Array.isArray(indexes) ? indexes : [];
  const patchObj = patch == null ? {} : patch;
  const changes = Array.isArray(patchObj.changes) ? patchObj.changes : [];

  const matched = {};
  for (let i = 0; i < idxList.length; i++) matched[idxList[i]] = true;

  const rows = [];
  const alerts = [];

  for (let i = 0; i < idxList.length; i++) {
    const idx = idxList[i];
    const item = list[idx];
    if (!item) continue;
    const itemName = item.name == null ? "" : String(item.name);

    const itemChanges = [];
    for (let j = 0; j < changes.length; j++) {
      if (changes[j] && changes[j].field !== "cancel") itemChanges.push(changes[j]);
    }
    const hasCancel = (function () {
      for (let j = 0; j < changes.length; j++) {
        if (changes[j] && changes[j].field === "cancel") return true;
      }
      return false;
    })();

    if (hasCancel) {
      let cancelQuote = "";
      for (let j = 0; j < changes.length; j++) {
        if (changes[j] && changes[j].field === "cancel") {
          cancelQuote = changes[j].quote == null ? "" : String(changes[j].quote);
          break;
        }
      }
      rows.push({
        index: idx,
        itemName: itemName,
        field: "cancel",
        from: null,
        to: null,
        quote: cancelQuote,
        kind: "cancelled",
      });
      continue;
    }

    for (let j = 0; j < itemChanges.length; j++) {
      const ch = itemChanges[j];
      const field = ch.field;
      let fromVal = null;
      if (field === "date" || field === "time" || field === "location") {
        fromVal = item[field] == null ? null : item[field];
      } else if (field === "materials") {
        fromVal = null;
      }

      let kind = "changed";
      if (field === "date" || field === "time" || field === "location") {
        const before = fromVal == null ? "" : String(fromVal);
        const after = ch.to == null ? "" : String(ch.to);
        if (before === after) kind = "unchanged";
      }

      rows.push({
        index: idx,
        itemName: itemName,
        field: field,
        from: fromVal,
        to: ch.to,
        quote: ch.quote == null ? "" : String(ch.quote),
        kind: kind,
      });
    }
  }

  const untouched = [];
  for (let i = 0; i < list.length; i++) {
    if (matched[i]) continue;
    untouched.push({
      index: i,
      itemName: list[i] && list[i].name != null ? String(list[i].name) : "",
    });
  }

  return {
    rows: rows,
    untouched: untouched,
    alerts: alerts,
  };
}

export function applyPatch(items, patch, indexes, timestamp) {
  const list = Array.isArray(items) ? items : [];
  const idxList = Array.isArray(indexes) ? indexes : [];
  const patchObj = patch == null ? {} : patch;
  const changes = Array.isArray(patchObj.changes) ? patchObj.changes : [];

  const newItems = [];
  for (let i = 0; i < list.length; i++) newItems.push(cloneNoticeItem(list[i]));

  const alerts = [];
  const detail = [];
  const summaryParts = [];

  for (let k = 0; k < idxList.length; k++) {
    const idx = idxList[k];
    const item = newItems[idx];
    if (!item) continue;
    const itemName = item.name == null ? "" : String(item.name);

    const hasCancel = (function () {
      for (let j = 0; j < changes.length; j++) {
        if (changes[j] && changes[j].field === "cancel") return true;
      }
      return false;
    })();

    if (hasCancel) {
      item.cancelled = true;
      item.progress = "无需办理";
      let quote = "";
      for (let j = 0; j < changes.length; j++) {
        if (changes[j] && changes[j].field === "cancel") {
          quote = changes[j].quote == null ? "" : String(changes[j].quote);
          break;
        }
      }
      detail.push({
        field: "cancel",
        from: null,
        to: null,
        quote: quote,
      });
      alerts.push("“" + itemName + "”已取消，请同学核对。");
      summaryParts.push(itemName + "取消");
      continue;
    }

    for (let j = 0; j < changes.length; j++) {
      const ch = changes[j];
      if (!ch) continue;
      const field = ch.field;

      if (field === "date") {
        const before = item.date == null ? null : item.date;
        if (before === ch.to) continue;
        const wasDone = item.progress === "已办理";
        item.date = ch.to;
        item.dateText = ch.to;
        detail.push({
          field: "date",
          from: before,
          to: ch.to,
          quote: ch.quote == null ? "" : String(ch.quote),
        });
        summaryParts.push(itemName + "日期 " + valueToText(before) + " → " + valueToText(ch.to));
        if (wasDone) {
          alerts.push("“" + itemName + "”同学已标过完成，现在日期改了，请同学自己决定是否重新办理。");
        }
      } else if (field === "time") {
        const before = item.time == null ? null : item.time;
        if (before === ch.to) continue;
        const wasDone = item.progress === "已办理";
        item.time = ch.to;
        // 新的安排结束时间并不知道，原来的结束时间必须作废，
        // 否则冲突判断会拿旧结束时间配上新开始时间，算出假的重叠。
        item.endTime = null;
        if (!item.status || typeof item.status !== "object") item.status = {};
        item.status.endTime = "not_mentioned";
        detail.push({
          field: "time",
          from: before,
          to: ch.to,
          quote: ch.quote == null ? "" : String(ch.quote),
        });
        summaryParts.push(itemName + "时间 " + valueToText(before) + " → " + valueToText(ch.to));
        if (wasDone) {
          alerts.push("“" + itemName + "”同学已标过完成，现在时间改了，请同学自己决定是否重新办理。");
        }
      } else if (field === "location") {
        const before = item.location == null ? null : item.location;
        if (before === ch.to) continue;
        item.location = ch.to;
        detail.push({
          field: "location",
          from: before,
          to: ch.to,
          quote: ch.quote == null ? "" : String(ch.quote),
        });
        summaryParts.push(itemName + "地点 " + valueToText(before) + " → " + valueToText(ch.to));
      } else if (field === "materials") {
        const names = Array.isArray(ch.to) ? ch.to : [];
        if (names.length === 0) continue;
        if (!Array.isArray(item.materials)) item.materials = [];
        const addedNames = [];
        for (let m = 0; m < names.length; m++) {
          item.materials.push({ name: names[m], ready: false });
          addedNames.push(names[m]);
        }
        detail.push({
          field: "materials",
          from: null,
          to: addedNames.slice(),
          quote: ch.quote == null ? "" : String(ch.quote),
        });
        summaryParts.push(itemName + "新增材料 " + addedNames.join("、"));
        if (addedNames.length > 0) {
          alerts.push("“" + itemName + "”新增了材料 " + addedNames.join("、") + "，需要单独准备。");
        }
      }
    }
  }

  const record = {
    time: timestamp == null ? "" : timestamp,
    summary: summaryParts.length > 0 ? summaryParts.join("；") : "补充通知未产生改动",
    changes: detail,
    rawText: patchObj.rawText == null ? "" : String(patchObj.rawText),
  };

  return {
    items: newItems,
    record: record,
    alerts: alerts,
  };
}
