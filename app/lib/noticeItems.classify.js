// 由 app/lib/noticeItems.js 机械搬迁而来，逻辑与原文一致。
import { extractNotice, isNegatedMaterialItem } from "./extractNotice.js";

// app/lib/noticeItems.js
// 把一条通知切成若干事项，每个事项自带日期/时间/地点/材料/对象和依据。
// 原则：拿不准就留空并标原因，绝不猜。






// ---------- 状态文案 ----------

export const STATUS_LABEL = {
  ok: "",
  not_mentioned: "原文未提及",
  not_applicable: "不适用",
  pending: "待确认",
  failed: "解析存疑",
};

export function statusLabel(s) {
  if (s == null) return "";
  const v = STATUS_LABEL[s];
  return v == null ? "" : v;
}

// ---------- 通知的主要时间类型 ----------
//
// 一条通知的时间该按「截止」还是「开始」来说，取决于它拆出来的事项。
// 判定口径：
// - 有任意一条 timeType === "deadline" → "deadline"（报名交表这类，还是要赶截止）
// - 一条 deadline 都没有，但有 timeType === "start" → "start"（讲座这类，是去参加）
// - 没有 items 数组或数组为空的老数据 → "deadline"（保持旧说法）
export function getNoticeTimeType(analysis) {
  const items =
    analysis && Array.isArray(analysis.items) ? analysis.items : [];
  if (items.length === 0) return "deadline";
  let hasStart = false;
  for (let i = 0; i < items.length; i++) {
    const t = items[i] && items[i].timeType;
    if (t === "deadline") return "deadline";
    if (t === "start") hasStart = true;
  }
  return hasStart ? "start" : "deadline";
}

// ---------- 切句 ----------

// 断句字符类：句号、分号、感叹号、问号、换行。逗号顿号不算断句。
export const SENTENCE_BREAK = "[。；;！？!?" + String.fromCharCode(10) + "]";

// 空白字符类内容：空格 / 制表 / 换行 / 回车 / 全角空格
export const SPACE_CLASS = String.fromCharCode(32, 9, 10, 13, 12288);

export function splitSentences(text) {
  const s = text == null ? "" : String(text);
  const out = [];
  if (!s) return out;

  const re = new RegExp(SENTENCE_BREAK);
  let start = 0;
  let i = 0;
  while (i < s.length) {
    if (re.test(s[i])) {
      const chunk = s.slice(start, i + 1);
      const leading =
        chunk.length -
        chunk.replace(new RegExp("^[" + SPACE_CLASS + "]+"), "").length;
      const trimmed = chunk.trim();
      if (trimmed) {
        out.push({ text: trimmed, start: start + leading });
      }
      start = i + 1;
    }
    i++;
  }
  if (start < s.length) {
    const chunk = s.slice(start);
    const leading =
      chunk.length -
      chunk.replace(new RegExp("^[" + SPACE_CLASS + "]+"), "").length;
    const trimmed = chunk.trim();
    if (trimmed) out.push({ text: trimmed, start: start + leading });
  }
  return out;
}

// ---------- 分类 ----------

// 手续类关键词：要办的事
const SUBMIT_WORDS = [
  "截止", "报送", "提交", "报名", "上交", "递交", "交到", "交至", "交于",
  "缴纳", "填写", "申请", "办理", "确认", "领取", "归还", "补交",
  // 第一轮自检补的：明确要动手做、但原来词表里没有的办事动词。
  // 真实踩过坑：实验室安全自查、毕业生图像采集这两类通知，
  // 整条通知一个事项都拆不出来，界面是空的，用户不知道要干什么。
  "自查", "自检", "整改", "排查", "核验", "复核", "登记", "采集", "携带",
  "上传", "申报", "备案", "复检", "补办", "补测", "补考",
];

// 活动类关键词：要去参加的事
const EVENT_WORDS = [
  "举行", "举办", "召开", "开始", "比赛", "讲座", "检查", "培训", "会议",
  "评审", "初赛", "决赛", "开赛", "开场", "开幕", "签到", "集合", "出发",
  // 第一轮自检补的：要到场参加的事。
  "体检", "演练", "考试", "笔试", "面试", "答辩", "宣讲会", "见面会",
  "参观", "观摩", "开班", "结业", "照相", "拍摄",
];

export function containsAny(text, words) {
  for (let i = 0; i < words.length; i++) {
    if (text.indexOf(words[i]) !== -1) return true;
  }
  return false;
}

// 返回 submit / event / null
export function classifySentence(sentence) {
  const raw = sentence && sentence.text != null ? String(sentence.text) : "";
  if (!raw) return null;

  // 【否定紧邻判定】
  // 只在「动词紧挨着否定引导词」时才算否定，不做整句找否定词。
  // 这样「无需报名」里的 报名 被否掉，「请提交报名表」里的 提交 不受影响。
  // 引导词与出口 isNegatedMaterialItem 同一批（无需/无须/不需要/不需/不必/不用），
  // 只做锚定「紧邻前方」的判定，不建通用黑名单、不动 SUBMIT_WORDS。
  const NEG_BEFORE_SUBMIT = new RegExp(
    "(?:无需|无须|不需要|不需|不必|不用)[ ]*$"
  );

  // 【为什么不能继续用带短路的老写法】
  //   旧版 hasSubmit = containsAny(...) 只问「有没有出现」，不看语境。
  //   需要改成：只有存在「至少一次出现、且这一次前面不是否定引导词」时，
  //   hasSubmit 才算真。
  //   逐词扫描全部出现，命中任意一处未否定即视为有提交指令。
  const SUBMIT_WORDS_LOCAL = SUBMIT_WORDS;
  let hasSubmit = false;
  for (const w of SUBMIT_WORDS_LOCAL) {
    if (!w) continue;
    let idx = raw.indexOf(w);
    while (idx !== -1) {
      // 取动词紧邻前方的原文（不含动词本身），看是否落在否定引导词末尾。
      const before = raw.slice(Math.max(0, idx - 8), idx);
      if (!NEG_BEFORE_SUBMIT.test(before)) {
        hasSubmit = true;
        break;
      }
      idx = raw.indexOf(w, idx + 1);
    }
    if (hasSubmit) break;
  }

  const hasEvent = containsAny(raw, EVENT_WORDS);

  if (hasSubmit && !hasEvent) return "submit";
  if (hasEvent && !hasSubmit) return "event";
  if (hasSubmit && hasEvent) {
    // 两类词都有：先看“截止/报送/提交/报名”是不是更靠前
    const submitIdx = firstIndexOfAny(raw, SUBMIT_WORDS);
    const eventIdx = firstIndexOfAny(raw, EVENT_WORDS);
    if (submitIdx !== -1 && (eventIdx === -1 || submitIdx < eventIdx)) {
      return "submit";
    }
    if (eventIdx !== -1) return "event";
    return "submit";
  }
  return null;
}

function firstIndexOfAny(text, words) {
  let best = -1;
  for (let i = 0; i < words.length; i++) {
    const idx = text.indexOf(words[i]);
    if (idx !== -1 && (best === -1 || idx < best)) best = idx;
  }
  return best;
}

// ---------- 零事项兜底 ----------
//
// 【为什么要有这一段】
// 真实踩过坑：请各实验室对照检查表完成自查，发现问题及时整改。
// 这条通知明确要办事，但整条通知一个事项都没拆出来，界面是空的，
// 用户拿到手不知道自己要干什么。根因有两层，
// 一层是分类词表漏了自查这类词，另一层是主流程遇到抽不出日期的句子直接跳过。
// 补词表只能补到认识的词，补不完，所以再加一道兜底。
//
// 【兜底怎么才算安全】
// 只在整条通知一个事项都没有的时候才走；只认祈使和义务这两种明确要办事的写法；
// 抽不到的一律留空并标原文未提及，绝不猜。

// 办事动词字符类。一律字符类，不用反斜杠加数字。
const ACTION_VERB_CLASS =
  "[做办提交报填缴领还补自查整改排查核验复核登记携带来回上传申报备案]";

// 祈使式：请某某去做某事。中间允许任意字，只要求二十字内出现办事动词。
// 【为什么中间不限定称呼】试过只放行各班各系全体这类称呼，
// 请各实验室对照检查表完成自查这种一句都命中不了，兜底等于白加。
const POLITE_ACTION_RE = new RegExp(
  "请[^。；;！？]{0,20}(?:" +
    ACTION_VERB_CLASS +
    "|完成|开展|参加|落实|组织|配合|对照|准备|领取|报到|采集|体检|演练)"
);

// 义务式：须于、应于、务必、必须、要求某某完成。
const OBLIGATION_RE = new RegExp(
  "(须|需|应|务必|必须|一律)[于在]" +
    "|要求[各班各系各院各寝室全体同学学生，,：: ]{0,12}" +
    "(完成|提交|报送|参加|办理|自查|整改|核验|登记|采集)"
);

// 请于某日前这类，动词没命中也要认。
const PLEASE_BY_RE = new RegExp("请[于在].{0,12}(前|之前|以前|内)");

// 第三类认定：事件名词 + 同句带时间或地点。
// 真实踩过坑：学术讲座通知只有 时间/地点/欢迎广大师生参加，一句请、一句须于都没有，
// 兜底直接跳过，整条零事项。但讲座本身就是一件要去参加的事。
// 只认明确的事件名词，且必须同句还有时间或地点跟着，否则不造。
export const EVENT_NOUN_FALLBACK = [
  "讲座", "说明会", "报告会", "评审会", "开幕式", "典礼", "演出",
  "培训", "会议", "比赛", "查寝", "升旗", "宣讲", "选举", "音乐节", "形策课",
];

// 时间线索：几点、点整、时分、上下午、年月日、周几、另行通知.
// 一律字符类，不用反斜杠加数字。
export const FALLBACK_TIME_HINT = new RegExp(
  "([0-9一二三四五六七八九十两]+[点时]|[0-9一二三四五六七八九十两]+分" +
  "|上午|下午|中午|晚上|早上|凌晨" +
  "|[0-9一二三四五六七八九十两]+月[0-9一二三四五六七八九十两]+[日号]?" +
  "|[0-9]{4}年|周[一二三四五六日天]|星期[一二三四五六日天]|另行通知)"
);

// 地点线索：地点词 + 楼上/楼/厅/室/馆/场/中心/校区/在某某.
export const FALLBACK_LOC_HINT = new RegExp(
  "(地点|在[^。；;！？]{0,20}" +
  "(楼|厅|室|馆|场|中心|校区|教室|报告厅))" +
  "|(楼|厅|室|馆|场|中心|校区|报告厅)"
);

// 第三类认定：服务动词 + 同句带地点或时间。
// 真实踩过坑：关于补办学生证的通知，只有 办理/需携带，没有请、没有须于，
// 兜底跳过，整条零事项。但补办本身就是要办的事。
export const SERVICE_VERB_FALLBACK = [
  "办理", "受理", "开放", "领取", "补办", "申报",
];

export function hasAnyWord(text, words) {
  for (let i = 0; i < words.length; i++) {
    if (text.indexOf(words[i]) !== -1) return true;
  }
  return false;
}

// 纯告知句式：荣获、特此通报、上线运行、放假安排这类，
// 有日期也不许造事项。真实三条纯告知都踩在这里。
// 【为什么不放 已于】已于在正常通知里太常见，比如报名已于11月1日开始，
// 放进来会误伤，而这三条纯告知已被下面别的词拦住，不需要它。
export const PURE_NOTICE_RE = new RegExp(
  "(荣获|特此通报|特此通知|上线运行|欢迎使用|放假安排|放假时间)"
);

// 改期说法：原定某日某活动调整至另一日。
// 【为什么要有这一类】
// 真实踩过坑：关于2026年秋季校园招聘会双选会的补充通知，
// 原定11月15日9点00的双选会调整至11月18日14点30，地点改为体育馆主馆，其余安排不变。
// 抽取模块把日期时间地点全抽对了（11月18日 / 14点30 / 体育馆主馆），
// 但整条零事项，界面空白。原因：双选会不在事件名词表里，一句请也没有，一句须于也没有，
// 三类兜底全没中。而改期本身就是一件要办的事——用户必须按新时间去。
// 改期说法就那么几个固定词，比活动名词可靠得多，所以单独认一类。
// 【怎么才安全】整条里必须真的出现改期引导词，且改期日期之后必须真的抽得出日期。
// 纯告知三条不含改期说法，碰不到这里。
const RESCHEDULE_HINT = new RegExp(
  "(调整(?:至|到|为)|延期(?:至|到)|推迟(?:至|到)|顺延(?:至|到)|" +
    "改(?:为|至|到)|变更(?:为|至|到)|更新(?:为|至|到))"
);

// 整条里有没有改期说法，有才走改期认定。
export function isRescheduleNotice(text) {
  const s = text == null ? "" : String(text);
  if (!s) return false;
  if (PURE_NOTICE_RE.test(s)) return false;
  return RESCHEDULE_HINT.test(s);
}

// 新增第三类：事件名词类 / 服务动词类。
// 两类都要求同句还有时间或地点跟着，否则不认，绝不勉强造。
function isNamedActionSentence(text) {
  const s = text == null ? "" : String(text);
  if (!s) return false;
  if (PURE_NOTICE_RE.test(s)) return false;

  const hasTime = FALLBACK_TIME_HINT.test(s);
  const hasLoc = FALLBACK_LOC_HINT.test(s);

  if (hasAnyWord(s, EVENT_NOUN_FALLBACK) && (hasTime || hasLoc)) {
    return true;
  }
  if (hasAnyWord(s, SERVICE_VERB_FALLBACK) && (hasTime || hasLoc)) {
    return true;
  }
  return false;
}

const COLLOQUIAL_EVENT_RE = new RegExp("(开旗|升旗|搬寝室)");
const COLLOQUIAL_SUBMIT_RE = new RegExp(
  "(接龙|截图|告诉我|给我|送到|打送|" +
  "(?:报告|手册|练习册|本儿|本|材料|照片|文件)[^。；;！？]{0,12}收|" +
  "收[^。；;！？]{0,12}(?:报告|手册|练习册|本儿|本|材料|照片|文件)|" +
  "带(?:上|着|好)?[^。；;！？]{0,16}(?:学生证|身份证|本儿|本|练习册|材料|照片))"
);
const COLLOQUIAL_SIMPLE_MATERIALS = ["学生证", "身份证", "积分截图"];

export const MATERIAL_NAME_SUFFIX = new RegExp(
  "(?:学生证|身份证|选民证|积分截图|实验报告|报告|练习册|手册|材料|照片|文件|在线表格|表格|登记表|报名表|申请表|表|单|册|本儿|本|笔|证书|证明|截图|复印件|简历|告知书|同意书|椅垫)$"
);
export const MATERIAL_CONTEXT_BAD = new RegExp(
  "(?:明天|今天|昨天|上课前|截止|的同学|可积极|要参加|请大家|命名为|抓紧|及时转发|告诉我|给我|同学.*完成|收$)"
);

function cleanMaterialCandidate(value) {
  let name = String(value == null ? "" : value).trim();
  name = name.replace(/^@?所有人/, "");
  name = name.replace(/^.*(?:没交|未交)/, "");
  name = name.replace(/^(?:一个|忘记|记得|请|要|需)/, "");
  return name.trim();
}

export function plausibleMaterial(value, opts) {
  const name = cleanMaterialCandidate(value);
  if (!name || name.length > 20) return null;
  if (MATERIAL_CONTEXT_BAD.test(name)) return null;
  const loose = opts && opts.loose === true;
  if (MATERIAL_NAME_SUFFIX.test(name)) return name;
  if (!loose) return null;
  // 【宽松模式：只在显式携带句里启用】
  // 毛巾 这类短名词不在 MATERIAL_NAME_SUFFIX 里，但明确出现在
  // 「请携带 X」结构里时可以信。这里只挡两类明确不该进来的残留：
  //   - 以动作字 着 / 收 开头（「带着X」补词遗留的 着X，「收X」谓语遗留的 收X）
  //   - 与 action-only 词完全相等（沿用 filterActionOnlyMaterials 的那一组）
  // 它不是新的通用黑名单，仅仅是 「带着」「收 X」两种已知句式产生的前缀残留。
  if (new RegExp("^(?:着|收)").test(name)) return null;
  if (new RegExp("^(?:注册|报名|参加|领取|填写|完成|确认|截止)$").test(name)) {
    return null;
  }
  return name;
}

export function sanitizeMaterialList(values, opts) {
  const out = [];
  const list = Array.isArray(values) ? values : [];
  for (const value of list) {
    const raw = typeof value === "string" ? value : value?.name;
    const name = plausibleMaterial(raw, opts);
    if (name && !out.includes(name)) out.push(name);
  }
  return out;
}

export function filterActionOnlyMaterials(values) {
  const list = Array.isArray(values) ? values : [];
  return list.filter((value) => {
    const name = String(typeof value === "string" ? value : value?.name || "").trim();
    if (!name) return false;
    if (MATERIAL_CONTEXT_BAD.test(name)) return false;
    return !/^(?:注册|报名|参加|领取|填写|完成|确认|截止)$/.test(name);
  });
}

export function classifyColloquialSentence(text) {
  const s = String(text || "");
  if (!s || PURE_NOTICE_RE.test(s) || isNoticeHeading(s)) return null;
  if (COLLOQUIAL_EVENT_RE.test(s)) return "event";
  // 收到文件是回复或告知，不是提交指令；若同句另有给我等明确动作仍可识别。
  const actionText = s.replace(/收到/g, "");
  if (COLLOQUIAL_SUBMIT_RE.test(actionText)) return "submit";
  return null;
}

export function inferColloquialMaterial(text) {
  const s = String(text || "");
  const clean = s.replace(/^@?所有人/, "");
  const patterns = [
    /带(?:上|着|好)?([0-9A-Za-z一-龥]{0,20}?(?:学生证|身份证|练习册|手册|照片|本儿|本))/,
    /填(?:写)?([0-9A-Za-z一-龥]{1,16}?(?:在线表格|表格|登记表|报名表|申请表))/,
    /([0-9A-Za-z一-龥]{1,20}?(?:实验报告|报告|练习册|手册|照片|本儿|本))(?=没交|未交|抓紧交)/,
    /收([0-9A-Za-z一-龥]{2,20}?(?:实验报告|报告|练习册|手册|截图|照片))/,
    /([0-9A-Za-z一-龥]{1,16}?(?:实验报告|报告|练习册|手册|照片|本儿|本))[^。；;！？]{0,16}收/,
    /([0-9A-Za-z一-龥]{2,16}?)用的本儿/,
    /([0-9A-Za-z一-龥]{1,12}?(?:报告|练习册|手册|本儿|本))[^。；;！？]{0,12}送到/,
  ];
  for (const pattern of patterns) {
    const match = clean.match(pattern);
    const raw = match && pattern.source.includes("用的本儿")
      ? match[1] + "本儿"
      : match?.[1];
    const name = match ? plausibleMaterial(raw) : null;
    // 【复用总清单的否定判断】这段是口语推断，原先只看「带 + 名词」，
    // 看不见前面的「不用」。用和 extractNotice 同一份 isNegatedMaterialItem
    // 对提取出来的名字做一次否定语境核验，判成「不用带」的直接跳过，
    // 继续试后面的 pattern 和兜底词表（学生证照常能走到）。
    if (name && !isNegatedMaterialItem(name, s)) return name;
  }
  for (const word of COLLOQUIAL_SIMPLE_MATERIALS) {
    if (s.includes(word) && !isNegatedMaterialItem(word, s)) return word;
  }
  if (/(?:^|[^夹])文件(?:这样|发给|给我|$)/.test(clean) &&
      !isNegatedMaterialItem("文件", s)) return "文件";
  return null;
}

export function buildColloquialName(text, kind, materials) {
  const s = String(text || "");
  if (kind === "event") {
    if (s.includes("搬寝室")) return "准备搬寝室";
    if (s.includes("升旗")) return "参加升旗";
    if (s.includes("开旗")) return "参加开旗";
    return "参加活动";
  }
  if (Array.isArray(materials) && materials.length > 0) return "提交" + materials[0];
  if (s.includes("国家奖学金")) return "确认参评国家奖学金";
  if (s.includes("接龙")) return "完成接龙";
  if (s.includes("告诉我")) return "确认参评意向";
  if (s.includes("送到") || s.includes("打送")) return "报送待确认材料";
  return "提交待确认材料";
}

function isNoticeHeading(text) {
  const s = String(text || "").trim().replace(new RegExp(SENTENCE_BREAK + "+$"), "");
  return s.length <= 40 && /通知$/.test(s) && !/[请须必须务必]/.test(s);
}

export function isActionSentence(text) {
  const s = text == null ? "" : String(text);
  if (!s) return false;
  if (isNoticeHeading(s)) return false;
  if (POLITE_ACTION_RE.test(s)) return true;
  if (PLEASE_BY_RE.test(s)) return true;
  if (OBLIGATION_RE.test(s)) return true;
  if (isNamedActionSentence(s)) return true;
  // 已经能分类为明确办事或活动的句子，即使没有日期也不能被吞掉。
  // 这一入口只在正常路径零事项时触发，不会给既有事项另造重复项。
  if (!PURE_NOTICE_RE.test(s) && classifySentence({ text: s })) return true;
  if (classifyColloquialSentence(s)) return true;
  return false;
}

// ---------- 事项名称 ----------

// 去掉句尾的标点，去掉“请各班”“请各寝室”这类呼语前缀
function cleanNameCandidate(s) {
  let t = String(s || "").trim();
  t = t.replace(new RegExp(SENTENCE_BREAK + "+$"), "");
  // 去掉开头的呼语
  t = t.replace(
    new RegExp("^(请|烦请|望|希望)?[各班各系各院各寝室全体学生同学们]*[，,：:]?"),
    ""
  );
  return t.trim();
}

// 从“提交/报送/交到…”这类动词处截取名称
const NAME_VERB_RE = new RegExp(
  "(提交|报送|上交|递交|缴纳|填写|办理|领取|归还|补交|报名|参加|出席|到场|签到|参加)"
);

// 活动名词白名单
const EVENT_NOUNS = [
  "评审会", "说明会", "初赛", "复赛", "决赛", "比赛", "讲座", "报告会", "典礼",
  "开幕式", "培训", "演练", "检查", "抽查", "查寝", "升旗", "宣讲", "选举",
  "音乐节", "验收", "答辩", "体检", "会议", "形策课",
];

export function pickEventNoun(text) {
  // 长名词优先
  const sorted = EVENT_NOUNS.slice().sort((a, b) => b.length - a.length);
  for (let i = 0; i < sorted.length; i++) {
    if (text.indexOf(sorted[i]) !== -1) return sorted[i];
  }
  return null;
}

// ---------- 材料归一化 ----------

// 统一把材料整理成 [{ name, ready }]：
// - 字符串数组 → 每项补 ready:false
