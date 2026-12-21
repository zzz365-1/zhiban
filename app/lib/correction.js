import { parseUserDateInput } from "./deadline.js";

export const CORRECTION_FIELD_LABELS = {
  name: "事项名称",
  date: "日期",
  time: "时间",
  location: "地点",
  materials: "材料",
};

function text(value) {
  return value == null ? "" : String(value).trim();
}

export function materialNames(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (typeof entry === "string") return entry.trim();
      return entry && entry.name != null ? String(entry.name).trim() : "";
    })
    .filter(Boolean);
}

export function formatCorrectionValue(fieldKey, value) {
  if (fieldKey === "materials") return materialNames(value).join("、");
  return text(value);
}

export function normalizeCorrectionValue(fieldKey, input, baseDate = new Date()) {
  if (!Object.hasOwn(CORRECTION_FIELD_LABELS, fieldKey)) {
    return { ok: false, error: "这个字段不支持人工纠正。" };
  }

  if (fieldKey === "materials") {
    const source = Array.isArray(input) ? materialNames(input) : text(input).split(new RegExp("[、,，]"));
    const names = [];
    for (const entry of source) {
      const name = text(entry);
      if (name && !names.includes(name)) names.push(name);
    }
    return { ok: true, value: names };
  }

  const value = text(input);
  if (fieldKey === "name" && !value) {
    return { ok: false, error: "事项名称不能为空。" };
  }
  if (fieldKey === "date" && value) {
    const parsed = parseUserDateInput(value, baseDate);
    if (!parsed) {
      return { ok: false, error: "日期格式不正确，请用 2027年1月12日 或 2027-01-12。" };
    }
    return { ok: true, value: parsed.normalized };
  }
  if (fieldKey === "time" && value) {
    const match = value.replace("：", ":").match(new RegExp("^([0-9]{1,2}):([0-9]{2})$"));
    if (!match) {
      return { ok: false, error: "时间格式不正确，请用二十四小时制，如 15:00。" };
    }
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) {
      return { ok: false, error: "时间超出合法范围，请检查小时和分钟。" };
    }
    return { ok: true, value: String(hours).padStart(2, "0") + ":" + match[2] };
  }
  return { ok: true, value: value || null };
}

function sameValue(fieldKey, left, right) {
  return formatCorrectionValue(fieldKey, left) === formatCorrectionValue(fieldKey, right);
}

function correctionQuote(item, fieldKey) {
  const fields = item && item.evidence && item.evidence.fields;
  const field = fields && fields[fieldKey];
  return (field && field.quote) || (item && item.evidence && item.evidence.quote) || "";
}

export function applyItemCorrection(
  analysis,
  index,
  fieldKey,
  input,
  now = new Date(),
  baseDate = new Date()
) {
  if (!analysis || !Array.isArray(analysis.items) || !analysis.items[index]) {
    return { ok: false, error: "没有找到要修改的事项。", analysis };
  }
  const normalized = normalizeCorrectionValue(fieldKey, input, baseDate);
  if (!normalized.ok) return { ...normalized, analysis };

  const item = analysis.items[index];
  const before = item[fieldKey];
  if (sameValue(fieldKey, before, normalized.value)) {
    return { ok: true, unchanged: true, analysis, record: null };
  }

  const target = { ...item };
  let value = normalized.value;
  if (fieldKey === "materials") {
    const oldReady = new Map(
      (Array.isArray(item.materials) ? item.materials : [])
        .filter((entry) => entry && typeof entry === "object")
        .map((entry) => [String(entry.name || "").trim(), Boolean(entry.ready)])
    );
    value = normalized.value.map((name) => ({ name, ready: oldReady.get(name) || false }));
  }
  target[fieldKey] = value;
  target._manual = true;
  target._manualFields = { ...(target._manualFields || {}), [fieldKey]: true };

  if (fieldKey === "name") {
    // 名称没有独立的抽取状态，只保留人工来源标记。
  } else if (fieldKey === "materials") {
    target.status = {
      ...(target.status || {}),
      materials: value.length > 0
        ? "ok"
        : target.kind === "event" || target.kind === "activity"
        ? "not_applicable"
        : "not_mentioned",
    };
  } else {
    target.status = {
      ...(target.status || {}),
      [fieldKey]: value ? "ok" : "not_mentioned",
    };
    if (fieldKey === "date") target.dateStatus = value ? "ok" : "not_mentioned";
  }

  const items = analysis.items.slice();
  items[index] = target;
  const timestamp = now instanceof Date ? now.getTime() : Number(now);
  const fieldLabel = CORRECTION_FIELD_LABELS[fieldKey];
  const record = {
    time: timestamp,
    source: "manual_correction",
    summary: "人工纠正事项「" + (target.name || "未命名事项") + "」的" + fieldLabel,
    changes: [{
      field: fieldKey,
      from: formatCorrectionValue(fieldKey, before),
      to: formatCorrectionValue(fieldKey, value),
      quote: correctionQuote(item, fieldKey),
      itemIndex: index,
      itemName: target.name || "未命名事项",
    }],
  };

  return {
    ok: true,
    unchanged: false,
    analysis: { ...analysis, items, _source: "manual" },
    record,
  };
}
