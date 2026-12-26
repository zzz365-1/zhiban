// 由 app/lib/noticeItems.js 机械搬迁而来，逻辑与原文一致。
import { extractNotice, isNegatedMaterialItem } from "./extractNotice.js";
import { buildItemEvidence, normalizeTimePhrase } from "./evidence.js";
import { buildDeadlineDate } from "./deadline.js";
import { SPACE_CLASS, splitSentences, classifySentence, EVENT_NOUN_FALLBACK, FALLBACK_TIME_HINT, FALLBACK_LOC_HINT, SERVICE_VERB_FALLBACK, hasAnyWord, PURE_NOTICE_RE, isRescheduleNotice, MATERIAL_NAME_SUFFIX, MATERIAL_CONTEXT_BAD, plausibleMaterial, sanitizeMaterialList, filterActionOnlyMaterials, classifyColloquialSentence, inferColloquialMaterial, buildColloquialName, isActionSentence, pickEventNoun } from './noticeItems.classify.js';
import { normalizeMaterials, buildSuggestions, buildName, isLegalTime, locationHasActionWord, inferFallbackLocation, inferExplicitFallbackDate, explicitStartTime, resolveDateDisplay, buildKey, isSubmitKind } from './noticeItems.normalize.js';

export function buildItems(rawText, options) {
  const text = rawText == null ? "" : String(rawText);
  const opts = options || {};
  const publishedAt = opts.publishedAt;
  const baseDate = opts.baseDate instanceof Date ? opts.baseDate : new Date();

  if (!text.trim()) return [];

  // 抽取整体信息（材料、地点、面向对象等作为兜底参考）
  let notice = null;
  try {
    notice = extractNotice(text);
  } catch (e) {
    notice = null;
  }

  const sentences = splitSentences(text);
  const items = [];
  let seq = 0;

  for (let si = 0; si < sentences.length; si++) {
    const sentence = sentences[si];
    const kind = classifySentence(sentence);

    if (!kind) continue;

    const isSubmit = isSubmitKind(kind);
    const timeType = isSubmit ? "deadline" : "start";
    const timeTypeLabel = isSubmit ? "办理截止" : "开始时间";

    // ---- 先对本句调用抽取模块，拿到真实值 ----
    let local = null;
    try {
      local = extractNotice(sentence.text);
    } catch (e) {
      local = null;
    }
    if (!local) continue;

    // ---- 选日期：手续取截止日期，活动取活动日期，互相兜底 ----
    let dateRaw = isSubmit
      ? (local.deadline || local.eventDate)
      : (local.eventDate || local.deadline);
    // ---- 选时间：手续取 time，活动取 eventTime，互相兜底 ----
    let timeRaw = isSubmit
      ? (local.time || local.eventTime)
      : (local.eventTime || local.time);
    // ---- 选结束时间：只有活动类要，手续类一律空 ----
    let endTimeRaw = isSubmit
      ? null
      : (local.eventEndTime || local.endTime);
    // ---- 地点 / 材料 / 面向对象 都取本句的 ----
    const locRaw = local.location || null;
    const extractedMaterials = Array.isArray(local.materials) ? local.materials : [];
    const inferredMaterial = isSubmit && extractedMaterials.length <= 1
      ? inferColloquialMaterial(sentence.text)
      : null;
    const matsRaw = !isSubmit
      ? []
      : (inferredMaterial
        ? [inferredMaterial]
        : filterActionOnlyMaterials(extractedMaterials));

    dateRaw = dateRaw == null ? null : String(dateRaw).trim();
    timeRaw = timeRaw == null ? null : String(timeRaw).trim();
    endTimeRaw = endTimeRaw == null ? null : String(endTimeRaw).trim();
    if (!isSubmit) timeRaw = explicitStartTime(sentence.text) || timeRaw;

    // 正常路径仍以能定位日期的句段为主。无日期行动交给零事项兜底，
    // 避免标题句和正文句同时生成重复事项。
    if (!dateRaw) continue;

    // ---- 相对日期换算，无基准保留原文并待确认 ----
    const resolvedDate = resolveDateDisplay(dateRaw, publishedAt);

    // ---- 交给依据模块反查定位（此时目标都是真实值） ----
    const evidence = buildItemEvidence(text, sentence, {
      date: resolvedDate.dateStatus === "ok" ? resolvedDate.date : null,
      dateText: dateRaw,
      time: timeRaw || null,
      location: locRaw,
      materials: matsRaw,
    });

    // 时间：以抽取值为准，配上的依据引用取 evidence 里的 quote
    let time = timeRaw || null;
    let dateText = dateRaw;

    // 地点：以抽取值为准
    let location = locRaw || null;

    // 材料：仅手续类，统一归一化为对象数组
    let materials = [];
    if (isSubmit) {
      materials = normalizeMaterials(matsRaw);
    }

    const suggestions = buildSuggestions(isSubmit, materials);

    // 面向对象
    let audience = null;
    if (local.audience) {
      audience = local.audience;
    } else if (notice && notice.audience) {
      audience = notice.audience;
    }

    const name = buildName(
      isSubmit,
      materials.map((m) => m.name),
      sentence.text,
      kind
    );

    const item = {
      key: buildKey(name, resolvedDate.date, time, seq),
      seq: seq,
      name: name,
      kind: kind,
      timeType: timeType,
      timeTypeLabel: timeTypeLabel,
      date: resolvedDate.date,
      dateText: dateText || null,
      time: time,
      endTime: endTimeRaw || null,
      location: location,
      materials: materials,
      suggestions: suggestions,
      audience: audience,
      progress: "待办理",
      dateStatus: resolvedDate.dateStatus,
      evidence: evidence || null,
      status: {
        date: resolvedDate.dateStatus,
        time: time ? "ok" : "not_mentioned",
        endTime: endTimeRaw ? "ok" : "not_mentioned",
        location: location ? "ok" : (isSubmit ? "not_mentioned" : "not_mentioned"),
        materials: isSubmit
          ? (materials.length > 0 ? "ok" : "not_mentioned")
          : "not_applicable",
        audience: audience ? "ok" : "not_mentioned",
      },
      _issues: [],
      _complete: true,
    };

    // 存疑初判：时间不合法、日期进不了日历
    if (item.time && !isLegalTime(item.time)) {
      item.status.time = "failed";
      item._issues.push("时间格式不合法：" + item.time);
    }

    if (item.date) {
      const d = buildDeadlineDate(item.date, item.time, baseDate);
      if (!d && item.dateStatus === "ok") {
        item.status.date = "failed";
        item._issues.push("日期无法进入日历：" + item.date);
      }
    }

    if (item.location && locationHasActionWord(item.location)) {
      item.status.location = "failed";
      item._issues.push("地点疑似混入动作词：" + item.location);
    }

    if (item._issues.length > 0) {
      item._complete = false;
    }

    items.push(item);
    seq++;
  }

  const built = items.length === 0
    ? buildFallbackItems(text, publishedAt, notice)
    : items;
  const supplemented = appendMissingNumberedActions(built, text, publishedAt, notice);
  return mergeEventCarryItems(supplemented, text);
}

// 整条通知零事项时的兜底生成。
// 逐句找明显要办事的句子，抽多少算多少，抽不到的字段留空并标原文未提及。
// 日期抽不到也照样生成，因为一件没有写日期的事仍然是事，
// 界面上会显示待确认，比给用户一个空白页强。
function buildFallbackItems(text, publishedAt, notice) {
  const sentences = splitSentences(text);
  const items = [];
  let seq = 0;

  for (let si = 0; si < sentences.length; si++) {
    const sentence = sentences[si];
    if (!isActionSentence(sentence.text)) continue;

    let local = null;
    try {
      local = extractNotice(sentence.text);
    } catch (e) {
      local = null;
    }
    if (!local) local = {};

    let dateRaw = local.deadline || local.eventDate || null;
    if (!dateRaw) dateRaw = inferExplicitFallbackDate(sentence.text);
    const timeRaw = local.time || local.eventTime || null;
    const endTimeRaw = local.eventEndTime || local.endTime || null;
    const locRaw = local.location || null;
    const colloquialKind = classifyColloquialSentence(sentence.text);
    const inferredMaterial = inferColloquialMaterial(sentence.text);
    const CARRY_HINT = new RegExp(
      "(?:携带|自备|需带(?![着上])|须带(?![着上])|请带(?![着上])|另带(?![着上])|带上|带好)"
    );
    const hasCarryHint = CARRY_HINT.test(sentence.text);
    // 【显式携带句走宽松版，其余走严格版】
    // 「请携带毛巾参加活动」里 extractNotice 已把总清单清成 ["毛巾"]，
    // 但严格版 plausibleMaterial 只认 MATERIAL_NAME_SUFFIX 后缀，
    // 毛巾不在词表里被丢掉，事项材料变空。句子明确是「携带 X」时，
    // 用 loose 版放宽后缀要求的唯一约束（仍挡 MATERIAL_CONTEXT_BAD 与已知脏前缀）。
    // 其他句子仍用严格版，避免整句放宽影响 43/44 的既断言。
    const extractedMats = sanitizeMaterialList(
      local.materials,
      hasCarryHint ? { loose: true } : undefined
    );

    // 【来源选择：显式携带句信总清单，口语句信推断】
    // 与上一版等价，见前文 为什么；此处一行不变。
    const inferredAllowed =
      inferredMaterial && !isNegatedMaterialItem(inferredMaterial, sentence.text)
        ? inferredMaterial
        : null;
    let matsRaw;
    if (extractedMats.length > 0 && hasCarryHint) {
      matsRaw = extractedMats;
    } else if (inferredAllowed) {
      matsRaw = [inferredAllowed];
    } else if (extractedMats.length > 0) {
      matsRaw = extractedMats;
    } else {
      matsRaw = [];
    }

    const resolvedDate = dateRaw
      ? resolveDateDisplay(String(dateRaw).trim(), publishedAt)
      : { date: null, dateStatus: "not_mentioned" };

    let time = timeRaw == null ? null : String(timeRaw).trim() || null;
    const endTime = endTimeRaw == null ? null : String(endTimeRaw).trim() || null;
    const location = inferFallbackLocation(sentence.text, locRaw);
    const materials = normalizeMaterials(matsRaw);

    let audience = null;
    if (local.audience) audience = local.audience;
    else if (notice && notice.audience) audience = notice.audience;

    // 第三类认定进来的句子，事件名词类不能按“手续”起名，
    // 否则 讲座 会被叫成“提交材料”，跟实际对不上。
    const classifiedKind = classifySentence(sentence);
    const namedKind = classifiedKind || colloquialKind || (hasAnyWord(sentence.text, EVENT_NOUN_FALLBACK) &&
      !hasAnyWord(sentence.text, SERVICE_VERB_FALLBACK)
      ? "event"
      : "submit");
    const isSubmit = namedKind === "submit";
    if (!isSubmit) time = explicitStartTime(sentence.text) || time;
    const name = colloquialKind
      ? buildColloquialName(sentence.text, colloquialKind, materials.map((m) => m.name))
      : buildName(
        isSubmit,
        materials.map((m) => m.name),
        sentence.text,
        namedKind
      );
    const evidence = buildItemEvidence(text, sentence, {
      date: resolvedDate.dateStatus === "ok" ? resolvedDate.date : null,
      dateText: dateRaw == null ? null : String(dateRaw).trim(),
      time: time,
      location: location,
      materials: matsRaw,
    });

    const item = {
      key: buildKey(name, resolvedDate.date, time, seq),
      seq: seq,
      name: name,
      kind: namedKind,
      timeType: isSubmit ? "deadline" : "start",
      timeTypeLabel: isSubmit ? "办理截止" : "开始时间",
      date: resolvedDate.date,
      dateText: dateRaw == null ? null : String(dateRaw).trim(),
      time: time,
      endTime: endTime,
      location: location,
      materials: isSubmit ? materials : [],
      suggestions: buildSuggestions(isSubmit, isSubmit ? materials : []),
      audience: audience,
      progress: "待办理",
      dateStatus: resolvedDate.dateStatus,
      evidence: evidence || null,
      status: {
        date: resolvedDate.dateStatus,
        time: time ? "ok" : "not_mentioned",
        endTime: endTime ? "ok" : "not_mentioned",
        location: location ? "ok" : "not_mentioned",
        materials: isSubmit
          ? (materials.length > 0 ? "ok" : "not_mentioned")
          : "not_applicable",
        audience: audience ? "ok" : "not_mentioned",
      },
      _issues: [],
      _complete: true,
      _fallback: true,
    };

    if (item.time && !isLegalTime(item.time)) {
      item.status.time = "failed";
      item._issues.push("时间格式不合法：" + item.time);
    }
    if (item.location && locationHasActionWord(item.location)) {
      item.status.location = "failed";
      item._issues.push("地点疑似混入动作词：" + item.location);
    }
    if (item._issues.length > 0) item._complete = false;

    items.push(item);
    seq++;
  }

  // 逐句都判不中，但整条里有改期说法：改期本身就是一件要办的事。
  // 这条通知双选会不在事件名词表里、没有请、没有须于，只有原定…调整至…
  // 改期日期和时间都用抽取模块抽到的调整后的值，不用作废的旧值。
  if (items.length === 0) {
    const resched = buildRescheduleItem(text, publishedAt, notice);
    if (resched) return [resched];
  }

  // 逐句都判不中，但整条里有事件名词、也有时间或地点：
  // 一行一个字段的写法（讲座 / 时间 / 地点 / 欢迎参加）很常见，
  // 这种整条再判一次，造一条事项。整条也判不中就还是零事项。
  if (items.length === 0) {
    const whole = buildWholeNoticeFallback(text, publishedAt, notice);
    if (whole) return [whole];
  }

  return items;
}

function reindexBuiltItems(items) {
  return items.map((item, index) => ({
    ...item,
    key: buildKey(item.name, item.date, item.time, index),
    seq: index,
  }));
}

// 正常路径会跳过没有日期的句子。编号列表中的独立前置行动不能因此被吞掉，
// 但已经被现有事项原文覆盖的句子不能重复添加。
function appendMissingNumberedActions(items, text, publishedAt, notice) {
  if (!Array.isArray(items) || items.length === 0) return items || [];
  const out = [...items];
  for (const sentence of splitSentences(text)) {
    if (!/^[0-9]+[.、]/.test(sentence.text)) continue;
    const covered = out.some((item) => {
      const quote = item?.evidence?.quote || "";
      return quote && (quote.includes(sentence.text) || sentence.text.includes(quote));
    });
    if (covered || !isActionSentence(sentence.text)) continue;
    const extra = buildFallbackItems(sentence.text, publishedAt, notice);
    for (const candidate of extra) {
      const duplicate = out.some((item) =>
        item.name === candidate.name &&
        (item.date || null) === (candidate.date || null) &&
        (item.time || null) === (candidate.time || null)
      );
      if (!duplicate) out.push({ ...candidate, _numberedFallback: true });
    }
  }
  return reindexBuiltItems(out);
}

const CARRY_SENTENCE_RE = new RegExp(
  "(?:携带|自备|需带|须带|请带|另带|带上|带着|带(?!领|来|队|头))"
);

// 携带物品是活动准备要求，不是另一件提交手续。只在一个明确活动、
// 且物品来自真实携带句时合并；多个活动或普通提交材料不做跨事项猜测。
function mergeEventCarryItems(items, text) {
  const list = Array.isArray(items) ? items : [];
  const events = list.filter((item) => item?.kind === "event");
  if (events.length !== 1) return list;
  const event = events[0];
  const carryMaterials = [];
  for (const sentence of splitSentences(text)) {
    if (!CARRY_SENTENCE_RE.test(sentence.text)) continue;
    let local = null;
    try {
      local = extractNotice(sentence.text);
    } catch (error) {
      local = null;
    }
    const headRe = new RegExp(
      "(?:携带|自备|需带(?![着上])|须带(?![着上])|请带(?![着上])|另带(?![着上])|带上|带好|带着|带(?!领|来|队|头|上|着|好))[了]?[上着好]?",
      "g"
    );
    const tail = sentence.text.replace(
      new RegExp("[。；;！？!?" + String.fromCharCode(10) + "].*$"),
      ""
    );
    const carryBodies = [];
    {
      let m = headRe.exec(tail);
      while (m) {
        const bodyStart = m.index + m[0].length;
        const after = tail.slice(bodyStart);
        const stop = after.search(new RegExp("[。；;！？!?，,、]"));
        carryBodies.push(stop === -1 ? after : after.slice(0, stop));
        headRe.lastIndex = bodyStart;
        m = headRe.exec(tail);
      }
    }
    for (const name of sanitizeMaterialList(local?.materials, { loose: true })) {
      if (isNegatedMaterialItem(name, sentence.text)) continue;
      if (/^(?:带|携|自|另|上|好|领|着|收)/.test(name)) continue;
      let matched = false;
      for (let ci = 0; ci < carryBodies.length; ci++) {
        if (carryBodies[ci].indexOf(name) !== -1) {
          matched = true;
          break;
        }
      }
      if (!matched) continue;
      if (!carryMaterials.includes(name)) carryMaterials.push(name);
    }
  }
  const removable = list.filter((item) => {
    const quote = item?.evidence?.quote || "";
    return item !== event &&
      item?._fallback === true &&
      item?.kind === "submit" &&
      !item?.date && !item?.time && !item?.location &&
      CARRY_SENTENCE_RE.test(quote);
  });
  if (carryMaterials.length === 0 && removable.length === 0) return list;

  const existing = normalizeMaterials(event.materials).map((material) => material.name);
  const combined = normalizeMaterials([...existing, ...carryMaterials]);
  const evidence = combined.length > 0
    ? buildItemEvidence(text, { text: text, start: 0 }, {
      date: event.dateStatus === "ok" ? event.date : null,
      dateText: event.dateText || null,
      time: event.time || null,
      location: event.location || null,
      materials: combined.map((material) => material.name),
    })
    : event.evidence;
  const merged = {
    ...event,
    materials: combined,
    status: {
      ...event.status,
      materials: combined.length > 0 ? "ok" : event.status?.materials,
    },
    evidence: evidence || event.evidence,
    _eventMaterialsMerged: combined.length > 0 || event._eventMaterialsMerged === true,
  };
  return reindexBuiltItems(
    list
      .filter((item) => item !== event && !removable.includes(item))
      .concat(merged)
      .sort((a, b) => (a.seq || 0) - (b.seq || 0))
  );
}

// ---------- 改期兜底 ----------
//
// 【为什么单独造一条】
// 原定11月15日9点00的双选会调整至11月18日14点30，地点改为体育馆主馆。
// 抽取模块对整条调用时，截止日期已经是调整后的 11月18日，时间 14点30，
// 活动时间同样是调整后的 14点30，作废的 9点00 已被改期逻辑挡在窗口外。
// 这里直接把这些抽到的值装成一条事项，不再按句分类，也不再拼词表。
//
// 【怎么才安全】
// 只在整条零事项时调用（调用处已保证）；
// 整条里必须真的出现改期说法；抽出的日期必须是调整后的那个，抽不到就不造；
// 纯告知三条不含改期说法，一条都碰不到。
function buildRescheduleItem(text, publishedAt, notice) {
  const s = text == null ? "" : String(text);
  if (!s) return null;
  if (!isRescheduleNotice(s)) return null;

  let local = null;
  try {
    local = extractNotice(s);
  } catch (e) {
    local = null;
  }
  if (!local) local = {};

  // 改期句：调整后的日期在抽取模块里落在 eventDate / deadline 上。
  // 两个都空说明改期日期没抽出来，宁可不造，也不拿作废日期顶上。
  const dateRaw = local.eventDate || local.deadline || null;
  if (!dateRaw) return null;

  const timeRaw = local.eventTime || local.time || null;
  const endTimeRaw = local.eventEndTime || local.endTime || null;
  const locRaw = local.location || null;

  const resolvedDate = resolveDateDisplay(String(dateRaw).trim(), publishedAt);

  const time = timeRaw == null ? null : String(timeRaw).trim() || null;
  const endTime = endTimeRaw == null ? null : String(endTimeRaw).trim() || null;
  const location = locRaw || null;

  let audience = null;
  if (local.audience) audience = local.audience;
  else if (notice && notice.audience) audience = notice.audience;

  // 名称：优先事件名词，没有再退回“按调整后时间参加”。
  const noun = pickEventNoun(s);
  const name = noun ? "参加" + noun : "按调整后时间参加活动";

  const evidence = buildItemEvidence(s, { text: s, start: 0 }, {
    date: resolvedDate.dateStatus === "ok" ? resolvedDate.date : null,
    dateText: String(dateRaw).trim(),
    time: time,
    location: location,
    materials: [],
  });

  const item = {
    key: buildKey(name, resolvedDate.date, time, 0),
    seq: 0,
    name: name,
    kind: "event",
    timeType: "start",
    timeTypeLabel: "开始时间",
    date: resolvedDate.date,
    dateText: String(dateRaw).trim(),
    time: time,
    endTime: endTime,
    location: location,
    materials: [],
    suggestions: buildSuggestions(false, []),
    audience: audience,
    progress: "待办理",
    dateStatus: resolvedDate.dateStatus,
    evidence: evidence || null,
    status: {
      date: resolvedDate.dateStatus,
      time: time ? "ok" : "not_mentioned",
      endTime: endTime ? "ok" : "not_mentioned",
      location: location ? "ok" : "not_mentioned",
      materials: "not_applicable",
      audience: audience ? "ok" : "not_mentioned",
    },
    _issues: [],
    _complete: true,
    _fallback: true,
    _rescheduleFallback: true,
  };

  if (item.time && !isLegalTime(item.time)) {
    item.status.time = "failed";
    item._issues.push("时间格式不合法：" + item.time);
  }
  if (item.location && locationHasActionWord(item.location)) {
    item.status.location = "failed";
    item._issues.push("地点疑似混入动作词：" + item.location);
  }
  if (item._issues.length > 0) item._complete = false;

  return item;
}

// ---------- 整条通知兜底 ----------
//
// 【为什么要有这一段】
// 真实踩过坑：学术讲座通知 / 时间 / 11月6日19点00 / 地点 / 图书馆三楼报告厅 /
// 欢迎广大师生参加。整条被切成四句，事件名词在第一句，时间在第二句，
// 地点在第三句，逐句判都不满足同句既有事件名词又有时间或地点，整条零事项。
// 但整条合起来看三样都齐。海报转过来的通知大量是这种一行一字段的写法。
//
// 【怎么才安全】
// 只在整条零事项时才走这一层（调用处已保证）；
// 事件名词、时间、地点都必须在整条原文里真实出现，抽不到的字段留空并标原文未提及；
// 纯告知三条必须拦住，一条都不能造出事项。

// 日期表达式：只在抽不出时用整条文本兜。时间线索已在 FALLBACK_TIME_HINT。
// 单独一条：X月X日[号]? 后可选时间。
const WHOLE_DATE_RE = new RegExp(
  "([0-9一二三四五六七八九十两]{1,4}月[0-9一二三四五六七八九十两]{1,3}[日号]?)"
);

// 时间表达式：X点[X分]，X:X 都认。取第一个。
// 空格一律用字符类，不用反斜杠加字母。
const WHOLE_TIME_RE = new RegExp(
  "([0-9一二三四五六七八九十两]{1,2}[ ]*[点时][ ]*[0-9一二三四五六七八九十两]{0,2}[ ]*分?" +
    "|[0-9]{1,2}:[0-9]{2})"
);

function buildWholeNoticeFallback(text, publishedAt, notice) {
  const s = text == null ? "" : String(text);
  if (!s) return null;

  // 纯告知必须拦住
  if (PURE_NOTICE_RE.test(s)) return null;

  // 整条里必须有事件名词，否则不认
  const noun = pickEventNoun(s);
  if (!noun) return null;

  const hasTime = FALLBACK_TIME_HINT.test(s);
  const hasLoc = FALLBACK_LOC_HINT.test(s);
  if (!hasTime && !hasLoc) return null;

  // 整条抠日期：先试抽取模块，抠不到再正则兜
  let local = null;
  try {
    local = extractNotice(s);
  } catch (e) {
    local = null;
  }
  if (!local) local = {};

  let dateRaw = local.eventDate || local.deadline || null;
  if (dateRaw == null) {
    const dm = s.match(WHOLE_DATE_RE);
    if (dm) dateRaw = dm[1];
  }

  let timeRaw = local.eventTime || local.time || null;
  if (timeRaw == null) {
    const tm = s.match(WHOLE_TIME_RE);
    if (tm) timeRaw = String(tm[1]).replace(new RegExp("[" + SPACE_CLASS + "]", "g"), "");
    // 19点00 归一成 19:00
    const hm = timeRaw && timeRaw.match(
      new RegExp("^([0-9一二三四五六七八九十两]{1,2})[点时]([0-9零一二三四五六七八九十]{0,2})分?$")
    );
    if (hm) {
      const hh = hm[1];
      const mmRaw = hm[2];
      const mm = mmRaw ? mmRaw : "00";
      const hhNum = hh.length === 1 ? "0" + hh : hh;
      const mmNum = mm.length === 1 ? "0" + mm : mm;
      timeRaw = hhNum + ":" + mmNum;
    }
  }
  timeRaw = timeRaw == null ? null : String(timeRaw).trim() || null;

  const endTimeRaw = local.eventEndTime || local.endTime || null;

  let location = local.location || null;
  if (!location) {
    // 从 地点 XX 或 XX楼/厅/室/馆/场/中心 抠
    // SPACE_CLASS 已含换行与回车，这里不必再单独写。
    const locLine = s.match(
      new RegExp("地点[：:，, ]?([^。；;！？" + SPACE_CLASS + "]{2,40})")
    );
    if (locLine) {
      location = locLine[1].trim() || null;
    } else {
      const locRough = s.match(
        new RegExp("([^。；;！？" + SPACE_CLASS + "]{2,20}(楼|厅|室|馆|场|中心|校区|教室|报告厅))")
      );
      if (locRough) location = locRough[1].trim() || null;
    }
  }
  if (location && locationHasActionWord(location)) {
    location = null;
  }

  const materials = [];
  let audience = null;
  if (local.audience) audience = local.audience;
  else if (notice && notice.audience) audience = notice.audience;

  const resolvedDate = dateRaw
    ? resolveDateDisplay(String(dateRaw).trim(), publishedAt)
    : { date: null, dateStatus: "not_mentioned" };

  const name = "参加" + noun;
  const evidence = buildItemEvidence(text, { text: s, start: 0 }, {
    date: resolvedDate.dateStatus === "ok" ? resolvedDate.date : null,
    dateText: dateRaw == null ? null : String(dateRaw).trim(),
    time: timeRaw,
    location: location,
    materials: materials,
  });

  const item = {
    key: buildKey(name, resolvedDate.date, timeRaw, 0),
    seq: 0,
    name: name,
    kind: "event",
    timeType: "start",
    timeTypeLabel: "开始时间",
    date: resolvedDate.date,
    dateText: dateRaw == null ? null : String(dateRaw).trim(),
    time: timeRaw,
    endTime: endTimeRaw == null ? null : String(endTimeRaw).trim(),
    location: location,
    materials: materials,
    suggestions: buildSuggestions(false, []),
    audience: audience,
    progress: "待办理",
    dateStatus: resolvedDate.dateStatus,
    evidence: evidence || null,
    status: {
      date: resolvedDate.dateStatus,
      time: timeRaw ? "ok" : "not_mentioned",
      endTime: endTimeRaw ? "ok" : "not_mentioned",
      location: location ? "ok" : "not_mentioned",
      materials: "not_applicable",
      audience: audience ? "ok" : "not_mentioned",
    },
    _issues: [],
    _complete: true,
    _fallback: true,
    _wholeFallback: true,
  };

  if (item.time && !isLegalTime(item.time)) {
    item.status.time = "failed";
    item._issues.push("时间格式不合法：" + item.time);
  }
  if (item.location && locationHasActionWord(item.location)) {
    item.status.location = "failed";
    item._issues.push("地点疑似混入动作词：" + item.location);
  }
  if (item._issues.length > 0) item._complete = false;

  return item;
}
