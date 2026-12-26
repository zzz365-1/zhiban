// 由 app/lib/noticeItems.js 机械搬迁而来，逻辑与原文一致。
import { buildItemEvidence, normalizeTimePhrase } from "./evidence.js";
import {
  normalizeChineseDate,
  resolveRelativeDate,
} from "./relativeDate.js";
import { SENTENCE_BREAK, SPACE_CLASS, containsAny, pickEventNoun } from './noticeItems.classify.js';

// - 对象数组   → 保留 name，ready 缺省补 false
// - 单项字符串 → 包成一项
// 不合法的项（无名字）丢弃。生成事项、读老数据都用这一个函数。
export function normalizeMaterials(materials) {
  const out = [];
  if (materials == null) return out;

  const list = Array.isArray(materials) ? materials : [materials];
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (m == null) continue;

    if (typeof m === "string") {
      const name = m.trim();
      if (!name) continue;
      out.push({ name: name, ready: false });
      continue;
    }

    if (typeof m === "object") {
      const name = m.name == null ? "" : String(m.name).trim();
      if (!name) continue;
      out.push({ name: name, ready: m.ready === true });
      continue;
    }

    // 数字等其他类型：当作名字
    const name = String(m).trim();
    if (!name) continue;
    out.push({ name: name, ready: false });
  }
  return out;
}

// ---------- 系统建议 ----------

export const SUGGESTION_SOURCE_SYSTEM = "system";

// 只用通用模板，绝不从原文取句子。
// 手续类：提醒提前把材料准备好、核对要求、别卡截止点。
// 活动类：提醒提前到场签到，明确不提准备材料。
export function buildSuggestions(isSubmit, materials) {
  const out = [];
  const mats = Array.isArray(materials) ? materials : [];

  if (isSubmit) {
    if (mats.length > 0) {
      out.push({
        text: "提前把" + mats[0].name + "填写或准备好",
        source: SUGGESTION_SOURCE_SYSTEM,
      });
    } else {
      out.push({
        text: "提前把要提交的内容准备好",
        source: SUGGESTION_SOURCE_SYSTEM,
      });
    }
    out.push({
      text: "对照通知再核对一遍材料和份数要求",
      source: SUGGESTION_SOURCE_SYSTEM,
    });
    out.push({
      text: "尽量提前办理，别卡在截止时间",
      source: SUGGESTION_SOURCE_SYSTEM,
    });
  } else {
    out.push({
      text: "提前十分钟到场",
      source: SUGGESTION_SOURCE_SYSTEM,
    });
    out.push({
      text: "到场后按现场要求签到",
      source: SUGGESTION_SOURCE_SYSTEM,
    });
  }

  return out;
}

// ---------- 通用动作词表 ----------
// 手续类没有材料时，按原文实际让做的动作起名，不再一律叫提交材料。
// 长动作在前，保证同一位置命中更长的那个。
const ACTION_WORDS = [
  "完成", "核对", "核实", "登录", "提交", "报送", "上交", "递交",
  "缴纳", "缴费", "填写", "办理", "领取", "归还", "报名", "参加", "出席",
  "到场", "签到", "确认", "复核", "核验", "上传", "申报", "登记", "采集",
  "自查", "整改", "排查", "补办", "补测", "补考",
];

// 时间状语：于/在 到 前/之前/以前 为止，含可选日期时间内容，整段去掉。
// 一律字符类，不用反斜杠加数字。
// 结尾必须真的落在 前/之前/以前/以内/内 上；中间只放行日期时间会用的字，
// 碰到 完成/核对 这类动作字就停，不能把动作一起吃掉。
// 一律字符类，不用反斜杠加数字。
const TIME_ADVERBIAL_RE = new RegExp(
  "(于|在)[0-9一二三四五六七八九十两" + SPACE_CLASS + "月日号点时分上下午晚早中" +
    "：:，,至到~～\-]*?(之前|以前|以内|前|内)"
);

// 呼语前缀：请某某同学、各班等。
const VOCATIVE_RE = new RegExp(
  "^(请|烦请|望|希望)[各班各系各院各寝室全体学生同学老师们组长成员]{0,20}[，,：:]?"
);

// 名称最大长度，保守截断，别把整句塞进去。
const NAME_MAX_LEN = 24;

function hasActionWord(text) {
  for (let i = 0; i < ACTION_WORDS.length; i++) {
    if (text.indexOf(ACTION_WORDS[i]) !== -1) return true;
  }
  return false;
}

// 从一小句里按动作词表起名。
// 规则：去掉句尾标点、去掉时间状语、去掉呼语；找最后一个动作动词，
// 从它起截到小句末；若紧邻前面还有动作动词则起点前移（到场签到保留到场）。
// 找不到动作词返回 null，由调用方给带待确认的谨慎名字。
function deriveActionName(sentenceText) {
  const s = sentenceText == null ? "" : String(sentenceText);
  if (!s) return null;

  // 按逗号取小句，取最后一小句里动作最靠后的那一段
  const clauses = s.split(new RegExp("[，,]"));
  let candidate = "";
  for (let ci = clauses.length - 1; ci >= 0; ci--) {
    let c = String(clauses[ci] || "").trim();
    if (!c) continue;

    // 句尾标点
    c = c.replace(new RegExp(SENTENCE_BREAK + "+$"), "").trim();
    // 时间状语整段去掉
    c = c.replace(TIME_ADVERBIAL_RE, "").trim();
    // 呼语前缀
    c = c.replace(VOCATIVE_RE, "").trim();
    // 去掉残留的于/在开头的孤立状语和“某某日前”尾巴
    c = c.replace(new RegExp("^(于|在)"), "").trim();

    if (hasActionWord(c)) {
      candidate = c;
      break;
    }
  }
  if (!candidate) return null;

  // 找最后一个动作动词的位置，长词优先
  let lastIdx = -1;
  let lastLen = 0;
  for (let i = 0; i < ACTION_WORDS.length; i++) {
    const w = ACTION_WORDS[i];
    const idx = candidate.lastIndexOf(w);
    if (idx === -1) continue;
    // 更靠后优先；同位置取更长的
    if (idx > lastIdx || (idx === lastIdx && w.length > lastLen)) {
      lastIdx = idx;
      lastLen = w.length;
    }
  }
  if (lastIdx === -1) return null;

  // 紧邻前面还有动作词就往前移，不再比长度，并且能连着往前移
  // （完成缴费保住完成，到场签到保住到场）
  let start = lastIdx;
  let moved = true;
  while (moved && start > 0) {
    moved = false;
    for (let i = 0; i < ACTION_WORDS.length; i++) {
      const w = ACTION_WORDS[i];
      if (start >= w.length &&
          candidate.slice(start - w.length, start) === w) {
        start = start - w.length;
        moved = true;
        break;
      }
    }
  }
  // 前一字紧挨着另一个动作词尾部的情况，如“签到”前“到场”留
  const head = candidate.slice(start);
  // 名称从动作词起截到小句末
  let name = head;
  // 去掉名尾动作后的语气词尾巴“逾期不再受理”这类不在同一小句，已按逗号切掉，
  // 仍兜一层：遇到“逾期”“不再受理”从那里截断
  const cutAt = name.indexOf("逾期");
  if (cutAt > 0) name = name.slice(0, cutAt);
  if (name.length > NAME_MAX_LEN) name = name.slice(0, NAME_MAX_LEN);
  name = name.replace(new RegExp(SENTENCE_BREAK + "+$"), "").trim();
  if (!name) return null;
  if (!hasActionWord(name)) return null;
  // 只剩一两个字太泛（如“办理”），按判断不出处理，交给调用方给待确认名字
  const bare = name.replace(new RegExp("[" + SPACE_CLASS + "]+", "g"), "");
  if (bare.length <= 2) {
    // 动词后置的“项目内容填写”等说法要保留完整动宾关系。
    if (/(?:项目内容|个人信息|报名信息|材料|资料|记录)(?:填写|登记|提交)$/.test(candidate)) {
      return candidate;
    }
    return null;
  }
  return name;
}
export function buildName(isSubmit, materials, sentenceText, kind) {
  const text = sentenceText == null ? "" : String(sentenceText);

  if (isSubmit) {
    // 手续类：提交 + 材料名
    if (Array.isArray(materials) && materials.length > 0) {
      return "提交" + materials[0];
    }
    // 无材料：按原文实际让做的动作起名，不再一律“提交材料”
    const actionName = deriveActionName(text);
    if (actionName) return actionName;
    // 【报名 必须至少有一次在肯定语境下出现，才敢用它造名字】
    // 旧版只看 text.indexOf("报名") !== -1，于是「无需报名」里的 报名
    // 一路把兜底事项命名成「提交报名表」，凭空造出一个“要提交”的动作。
    // 现在逐次扫 报名 的出现，紧邻前方若是 无需/无须/… 就当这次是“被否定的”；
    // 有任意一次出现前面不是否定词，才认作真报名指令。
    // 全部命中都被否定 → 落到后面的「待确认办理事项」，不编造提交动作。
    const NEG_BEFORE_BAOMING = new RegExp(
      "(?:无需|无须|不需要|不需|不必|不用)[ ]*$"
    );
    let hasAffirmativeBaoming = false;
    {
      let bi = text.indexOf("报名");
      while (bi !== -1) {
        const before = text.slice(Math.max(0, bi - 8), bi);
        if (!NEG_BEFORE_BAOMING.test(before)) {
          hasAffirmativeBaoming = true;
          break;
        }
        bi = text.indexOf("报名", bi + 1);
      }
    }
    if (hasAffirmativeBaoming) return "提交报名表";
    // 实在判断不出动作：谨慎名字，带待确认
    return "待确认办理事项";
  }

  // 活动类
  const noun = pickEventNoun(text);
  if (noun) {
    if (text.indexOf("配合") !== -1 || text.indexOf("接受") !== -1) {
      return "配合" + noun;
    }
    return "参加" + noun;
  }
  // 没有活动名词：先试按原文动作起名（到场签到 / 参加比赛 这类）
  const actionName = deriveActionName(text);
  if (actionName) return actionName;
  if (text.indexOf("配合") !== -1 || text.indexOf("接受") !== -1) {
    return "配合活动";
  }
  return "参加活动";
}

// ---------- 时间合法性 ----------

const TIME_RE = new RegExp("^([01][0-9]|2[0-3]):[0-5][0-9]$");

export function isLegalTime(t) {
  if (t == null) return true;
  return TIME_RE.test(String(t));
}

// 动作词（地点里混进这些就存疑）
const LOCATION_BAD_WORDS = [
  "报送", "提交", "交到", "交至", "递交", "上交", "缴纳", "填写",
  "办理", "领取", "报名", "参加", "签到",
];

export function locationHasActionWord(loc) {
  if (!loc) return false;
  return containsAny(String(loc), LOCATION_BAD_WORDS);
}

function cleanFallbackLocation(value) {
  if (!value) return null;
  const location = String(value).replace(/@(?:所有人|全体成员).*$/, "").trim();
  if (!location) return null;
  if (/(?:告诉我|找我|干过|搬寝室)/.test(location)) return null;
  return location;
}

export function inferFallbackLocation(text, extracted) {
  const existing = cleanFallbackLocation(extracted);
  if (existing) return existing;
  const s = String(text || "");
  const classroom = s.match(/教室[：: ]?([A-Za-z0-9][A-Za-z0-9-]{1,9})/);
  if (classroom) return classroom[1];
  const room = s.match(
    /(?:送到|交到|交至|送至)[ ]*((?:[一二三四五六七八九十0-9]+教|教学楼|实验楼)[-A-Za-z0-9]*[0-9]{2,4}|[A-Za-z]?[0-9]{3,4})/
  );
  if (room) return room[1];
  const hall = s.match(/([一-龥]{2,8}(?:礼堂|报告厅))/);
  if (hall) return hall[1];
  if (s.includes("寝室") && /(?:查寝|寝室卫生|收拾好寝室)/.test(s)) return "寝室";
  return null;
}

export function inferExplicitFallbackDate(text) {
  const s = String(text || "");
  const parenthesized = s.match(/[（(]([0-9]{1,2}月[0-9]{1,2}[日号]?)[）)]/);
  if (parenthesized) return parenthesized[1];
  const weekdays = s.match(
    /(?:下下周|下星期|下周|本周|这星期|这周|星期|周)[一二三四五六日天]/g
  );
  return weekdays && weekdays.length === 1 ? weekdays[0] : null;
}

export function explicitStartTime(text) {
  const match = String(text || "").match(
    /((?:上午|下午|中午|晚上|凌晨|早上|早晨|傍晚|晚|早)?[0-9一二三四五六七八九十两]{1,2}(?:点(?:[0-9一二三四五六七八九十两]{1,2})?|:[0-9]{2}))[ ]*开始/
  );
  return match ? normalizeTimePhrase(match[1]) : null;
}

// ---------- 相对日期判定 ----------

function isRelativeDateText(t) {
  if (!t) return false;
  const s = String(t).trim();
  if (!s) return false;
  // 明确相对说法：今天/明天/后天/周几/本月底/下月初/X天后 之类
  const relWords = [
    "今天", "明天", "后天", "大后天", "次日", "隔天", "即日",
    "下周", "本周", "这周", "下下", "下个", "这个", "下周", "本星期",
    "本月底", "本月末", "本月初", "下月底", "下月末", "下月初",
    "本月", "下月",
  ];
  if (containsAny(s, relWords)) return true;
  if (new RegExp("(?:周|星期)[一二三四五六日天]$").test(s)) return true;
  if (new RegExp("^[0-9]{1,2}[日号]$").test(s)) return true;
  if (new RegExp("^[0-9一二三四五六七八九十两]+(天|日|周|个星期|个月|年)(内|后|之内|之后|以后)").test(s)) {
    return true;
  }
  return false;
}

// ---------- 日期与时间赋值 ----------

function toDateText(raw) {
  if (raw == null) return null;
  const s = String(raw).trim();
  return s ? s : null;
}

// 把日期原文写法 + 基准日期 折算成展示日期（字符串）和 dateStatus
// 返回 { date, dateStatus }
export function resolveDateDisplay(dateText, publishedAt) {
  if (!dateText) {
    return { date: null, dateStatus: "not_mentioned" };
  }

  const norm = normalizeChineseDate(dateText);

  // 含有明确年月日：直接当展示值
  const hasFullYear = new RegExp("[0-9]{4}年").test(norm);
  if (hasFullYear && !isRelativeDateText(norm)) {
    return { date: norm, dateStatus: "ok" };
  }

  // 相对说法
  if (isRelativeDateText(norm)) {
    if (!publishedAt) {
      // 没有基准：保留原文词，标待确认
      return { date: dateText, dateStatus: "pending" };
    }
    const base = publishedAt instanceof Date ? publishedAt : new Date(publishedAt);
    if (isNaN(base.getTime())) {
      return { date: dateText, dateStatus: "pending" };
    }
    const r = resolveRelativeDate(norm, base);
    if (r && r.normalized) {
      return { date: r.normalized, dateStatus: "ok" };
    }
    // 换算不出来：保留原文并标待确认
    return { date: dateText, dateStatus: "pending" };
  }

  // 只有月日
  const md = norm.match(new RegExp("^([0-9]{1,2})月([0-9]{1,2})[日号]?$"));
  if (md) {
    return { date: norm, dateStatus: "ok" };
  }

  // 其他情况：原文保留，交给校验判断
  return { date: norm, dateStatus: "ok" };
}

// ---------- 主构建 ----------

export function buildKey(name, date, time, seq) {
  return [name, date || "", time || "", seq].join("|");
}

export function isSubmitKind(kind) {
  return kind === "submit";
}
