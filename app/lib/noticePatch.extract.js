// 由 app/lib/noticePatch.js 机械搬迁而来，逻辑与原文一致。
import { parseNumber, normalizeTimePhrase } from "./evidence.js";

// app/lib/noticePatch.js
// 识别“补充通知”里的变更点：判断一句话是不是变更句，抽出改了哪个字段、原值、新值、依据原句。
// 只做抽取，不改动原通知的事项；无法确定的地方一律记入 ambiguities，绝不猜。




// ---------- 变更句判定 ----------

// 变更词表：出现任意一个，本句视为变更句
export const PATCH_WORDS = [
  "调整到", "调整至", "调整", "改为", "改成", "变更",
  "推迟", "延后", "延期", "顺延", "提前", "改到", "改至",
  "取消", "不再", "撤销", "新增", "增加", "补充", "另行通知",
  "需提交", "还需交", "还要交", "需交", "还要提交", "需提供",
];

export function containsAny(text, words) {
  for (let i = 0; i < words.length; i++) {
    if (text.indexOf(words[i]) !== -1) return true;
  }
  return false;
}

export function firstIndexOfAny(text, words) {
  let best = -1;
  for (let i = 0; i < words.length; i++) {
    const idx = text.indexOf(words[i]);
    if (idx !== -1 && (best === -1 || idx < best)) best = idx;
  }
  return best;
}

// 补充后面跟这些词时，属于“补充通知”这类固定说法，不算变更词
const SUPPLEMENT_FOLLOW_WORDS = ["通知", "说明", "公告", "事项", "安排"];

// 收件说明里的不再只是说明逾期不收，不算变更词。
// 这是一组很窄的固定说法，不扩成通用动作词黑名单，免得误伤单位名。
const RECEIPT_NOT_WORDS = [
  "逾期不再",
  "过期不再",
  "不再受理",
  "不再接收",
  "不再接受",
];

// 只看不再前两字或后两字是否构成收件说明固定说法
function isReceiptNotPhrase(text, idx) {
  const s = String(text == null ? "" : text);
  const before2 = s.slice(Math.max(0, idx - 2), idx);
  const after2 = s.slice(idx + "不再".length, idx + "不再".length + 2);
  for (let i = 0; i < RECEIPT_NOT_WORDS.length; i++) {
    const w = RECEIPT_NOT_WORDS[i];
    if (w.indexOf("不再") === 0) {
      if (after2 === w.slice("不再".length)) return true;
    } else {
      if (before2 === w.slice(0, w.length - "不再".length)) return true;
    }
  }
  return false;
}

// 判断补充在 text 的补充位置是否属于固定说法
function isSupplementFixedPhrase(text, idx) {
  const after = String(text).slice(idx + "补充".length);
  for (let i = 0; i < SUPPLEMENT_FOLLOW_WORDS.length; i++) {
    if (after.indexOf(SUPPLEMENT_FOLLOW_WORDS[i]) === 0) return true;
  }
  return false;
}

// 补充通知这类固定说法里的补充不算变更词，收件说明里的不再也不算，
// 其余词出现即命中
function hasEffectivePatchWord(text) {
  const s = String(text == null ? "" : text);
  for (let i = 0; i < PATCH_WORDS.length; i++) {
    const w = PATCH_WORDS[i];
    if (w === "补充") {
      let from = 0;
      while (true) {
        const idx = s.indexOf("补充", from);
        if (idx === -1) break;
        if (!isSupplementFixedPhrase(s, idx)) return true;
        from = idx + "补充".length;
      }
      continue;
    }
    if (w === "不再") {
      let from = 0;
      while (true) {
        const idx = s.indexOf("不再", from);
        if (idx === -1) break;
        if (!isReceiptNotPhrase(s, idx)) return true;
        from = idx + "不再".length;
      }
      continue;
    }
    if (s.indexOf(w) !== -1) return true;
  }
  return false;
}

export function isPatchSentence(sentenceText) {
  const s = sentenceText == null ? "" : String(sentenceText);
  if (!s) return false;
  return hasEffectivePatchWord(s);
}

// ---------- 取消 / 其余不变 判定 ----------

export const CANCEL_WORDS = ["取消", "不再举行", "不再举办", "撤销", "不再"];

export const KEEP_OTHERS_WORDS = [
  "其余安排不变", "其他安排不变", "其余不变", "其他不变",
  "其余事项不变", "其他事项不变",
];

// ---------- 待定类说法 ----------

export const PENDING_WORDS = ["另行通知", "待定", "暂定", "择期"];

// ---------- 日期抽取 ----------

// 中文数字映射，用于把 十一 转成 11
const CN_DIGITS = {
  "零": 0, "〇": 0, "一": 1, "二": 2, "两": 2, "三": 3, "四": 4,
  "五": 5, "六": 6, "七": 7, "八": 8, "九": 9,
};

function cnToInt(s) {
  const t = String(s == null ? "" : s).trim();
  if (!t) return null;
  if (new RegExp("^[0-9]+$").test(t)) return parseInt(t, 10);
  if (t === "十") return 10;
  // 十X / X十 / X十Y
  const m = t.match(new RegExp("^([一二两三四五六七八九])?十([一二三四五六七八九])?$"));
  if (m) {
    const tens = m[1] ? CN_DIGITS[m[1]] : 1;
    const ones = m[2] ? CN_DIGITS[m[2]] : 0;
    return tens * 10 + ones;
  }
  // 单字
  if (t.length === 1 && CN_DIGITS[t] != null) return CN_DIGITS[t];
  return null;
}

// 匹配 月/日 日期写法（中文或阿拉伯数字），返回原文位置和原文写法
// 支持：十一月八日 / 11月8日 / 11月8号 / 十一月八号
const DATE_ITEM_RE = new RegExp(
  "[0-9一二两三四五六七八九十]{1,3}月[0-9一二两三四五六七八九十]{1,3}[日号]",
  "g"
);

export function findDates(text) {
  const out = [];
  const s = String(text == null ? "" : text);
  const re = new RegExp(DATE_ITEM_RE.source, "g");
  let m;
  while ((m = re.exec(s)) !== null) {
    out.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  }
  return out;
}

// ---------- 时间抽取（复用 evidence.js 的 normalizeTimePhrase） ----------

// 时间候选：中文时间说法 / 二十四小时制
// 中文：晚上七点 / 下午五点 / 晚上六点半 / 晚7点 / 晚七点半 / 十一点 / 七点半 / 十九点 / 十九点整 等
// 【为什么要补一个单独的晚字】
// 真实踩过坑：因故取消原定11月28日晚7点的决赛，
// 晚字不在时段词表里，正则只圈到 7点，归一化之后成了 07:00，
// 晚上七点被当成早上七点，差了十二个小时。
// 长词必须排在短词前面，晚上和晚间要排在晚前面，否则晚上七点会被拆开。
const TIME_ITEM_RE = new RegExp(
  "(上午|下午|中午|晚上|晚间|凌晨|早上|傍晚|晚)?[0-9一二两三四五六七八九十]{1,3}[点:：]([0-9一二两三四五六七八九十]{1,2}分?|半|整)?",
  "g"
);

export function findTimes(text) {
  const out = [];
  const s = String(text == null ? "" : text);
  const re = new RegExp(TIME_ITEM_RE.source, "g");
  let m;
  while ((m = re.exec(s)) !== null) {
    const raw = m[0];
    const norm = normalizeTimePhrase(raw);
    // 归一化成功才收，失败说明不是时间说法
    if (norm == null) continue;
    out.push({
      raw: raw,
      normalized: norm,
      start: m.index,
      end: m.index + raw.length,
    });
  }
  return out;
}

// ---------- 地点抽取 ----------

const LOCATION_VERB_WORDS = ["改动", "改到", "改至", "改为", "改成", "调整到", "调整至", "变更为", "变更到"];

// 取变更词后面的内容（去掉动词、去掉开头的 为/到/至/成、截到标点）。抽不到返回 null。
function sliceAfterLocationVerb(text, verbSearchStart) {
  const s = String(text == null ? "" : text);
  let verbIdx = -1;
  let verbLen = 0;
  for (let i = 0; i < LOCATION_VERB_WORDS.length; i++) {
    const w = LOCATION_VERB_WORDS[i];
    const idx = s.indexOf(w, verbSearchStart);
    if (idx !== -1 && (verbIdx === -1 || idx < verbIdx)) {
      verbIdx = idx;
      verbLen = w.length;
    }
  }
  if (verbIdx === -1) return null;

  let rest = s.slice(verbIdx + verbLen);
  rest = rest.replace(new RegExp("^[为到至成]+"), "");

  const stop = rest.search(new RegExp("[。；;，,！？!?]"));
  let loc = stop === -1 ? rest : rest.slice(0, stop);
  loc = loc.trim();
  loc = loc.replace(new RegExp("(举行|召开|进行|开会)$"), "").trim();
  return loc || null;
}

// 判断一段内容是不是纯日期或者纯时间
function isPureDateOrTime(seg) {
  const t = String(seg == null ? "" : seg)
    .replace(
      new RegExp(
        "[" + String.fromCharCode(32, 9, 10, 13, 12288) + "，,。；;！？!?]"
      ),
      ""
    )
    .trim();
  if (!t) return true;

  const ds = findDates(t);
  if (ds.length === 1 && ds[0].start === 0 && ds[0].end === t.length) return true;

  const ts = findTimes(t);
  if (ts.length === 1 && ts[0].start === 0 && ts[0].end === t.length) return true;

  // 日期连着时间，比如 十一月九日十九点
  if (ds.length === 1 && ts.length >= 1) {
    const d = ds[0];
    for (let i = 0; i < ts.length; i++) {
      const tm = ts[i];
      if (d.start === 0 && tm.end === t.length && tm.start >= d.end) return true;
      if (tm.start === 0 && d.end === t.length && d.start >= tm.end) return true;
    }
  }
  return false;
}

// 地点句：优先以“地点”二字为锚点，只在它后面找改动词
export function extractLocation(text) {
  const s = String(text == null ? "" : text);
  if (!s) return null;

  const anchorIdx = s.indexOf("地点");
  if (anchorIdx !== -1) {
    const loc = sliceAfterLocationVerb(s, anchorIdx + "地点".length);
    if (loc) return { text: loc };
    return null;
  }

  // 整句没有地点二字：退一步找改动词，但内容是纯日期或纯时间就放弃
  const loc = sliceAfterLocationVerb(s, 0);
  if (!loc) return null;
  if (isPureDateOrTime(loc)) return null;
  return { text: loc };
}

// ---------- 材料抽取 ----------

const MATERIAL_VERB_WORDS = [
  "需提交", "还需交", "还要交", "需交", "还要提交", "需提供",
  "补充", "新增", "增加",
];

// 材料项过滤：长度小于两个字，或者本身就是空话的，不收
const MATERIAL_NOISE_WORDS = ["通知", "说明", "公告", "事项", "安排"];

function isNoiseMaterial(name) {
  const t = String(name == null ? "" : name).trim();
  if (t.length < 2) return true;
  for (let i = 0; i < MATERIAL_NOISE_WORDS.length; i++) {
    if (t === MATERIAL_NOISE_WORDS[i]) return true;
  }
  return false;
}

// 找材料变更动词位置：补充需排除“补充通知”这类固定说法
function findMaterialVerb(text) {
  const s = String(text == null ? "" : text);
  let best = -1;
  let bestLen = 0;
  for (let i = 0; i < MATERIAL_VERB_WORDS.length; i++) {
    const w = MATERIAL_VERB_WORDS[i];
    if (w === "补充") {
      let from = 0;
      while (true) {
        const idx = s.indexOf("补充", from);
        if (idx === -1) break;
        if (!isSupplementFixedPhrase(s, idx)) {
          if (best === -1 || idx < best) {
            best = idx;
            bestLen = w.length;
          }
          break;
        }
        from = idx + "补充".length;
      }
      continue;
    }
    const idx = s.indexOf(w);
    if (idx !== -1 && (best === -1 || idx < best)) {
      best = idx;
      bestLen = w.length;
    }
  }
  if (best === -1) return null;
  return { idx: best, len: bestLen };
}

export function extractMaterials(text) {
  const s = String(text == null ? "" : text);
  const hit = findMaterialVerb(s);
  if (!hit) return null;

  let rest = s.slice(hit.idx + hit.len);
  rest = rest.replace(new RegExp("^的"), "");

  const stop = rest.search(new RegExp("[。；;，,！？!?]"));
  let seg = stop === -1 ? rest : rest.slice(0, stop);
  seg = seg.trim();
  seg = seg.replace(new RegExp("^(新增|补充|增加)"), "").trim();

  if (!seg) return null;

  const rawParts = seg
    .split(new RegExp("[、，,]|和|及|与"))
    .map((x) => x.trim())
    .filter((x) => x.length > 0);

  const parts = [];
  for (let i = 0; i < rawParts.length; i++) {
    if (isNoiseMaterial(rawParts[i])) continue;
    parts.push(rawParts[i]);
  }

  if (parts.length === 0) return null;
  return parts;
}

// ---------- 目标提示词 ----------

const TARGET_NOUNS = [
  "评审会", "复赛", "初赛", "决赛", "比赛", "讲座", "报告会",
  "典礼", "开幕式", "培训", "演练", "检查", "抽查", "验收",
  "答辩", "体检", "会议", "活动",
];

export function extractTargetHint(text) {
  const s = String(text == null ? "" : text);
  const sorted = TARGET_NOUNS.slice().sort((a, b) => b.length - a.length);
  for (let i = 0; i < sorted.length; i++) {
    if (s.indexOf(sorted[i]) !== -1) return sorted[i];
  }
  return "";
}

// ---------- 主函数 ----------

// 待定类说法单独一组：只有在原文另有别的变更证据、或明确提到原安排时，
// 才算补充通知的一部分；否则只是“信息还没写全”的普通通知。
export const PENDING_ONLY_PATCH_WORDS = ["另行通知", "待定", "暂定", "择期"];

// 回指词：明确指向原安排的固定说法
export const BACK_REFERENCE_WORDS = ["原定", "原计划", "原安排", "原时间", "原地点"];

// 原文里是否有待定类词以外的变更词命中
// 复用 hasEffectivePatchWord 的既有过滤（补充通知固定说法、逾期不再受理），
// 只是把整条原文里的待定类词先挖掉再判定。
export function hasNonPendingPatchWord(text) {
  const s = String(text == null ? "" : text);
  if (!containsAny(s, PENDING_ONLY_PATCH_WORDS)) return hasEffectivePatchWord(s);
  let masked = s;
  for (let i = 0; i < PENDING_ONLY_PATCH_WORDS.length; i++) {
    const w = PENDING_ONLY_PATCH_WORDS[i];
    while (masked.indexOf(w) !== -1) {
      masked = masked.replace(w, " ");
    }
  }
  return hasEffectivePatchWord(masked);
}
