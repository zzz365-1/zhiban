// 由 app/lib/extractNotice.js 机械搬迁而来，逻辑与原文一致。
/**
 * 规则式通知信息提取器
 *
 * 全文件避免正则反斜杠：数字用 [0-9]、空白用 [ ]、中文用 [一-龥]。
 * 原因：这个项目在反斜杠转义上连续栽过三次跟头——同一份正则，
 * 从字面量改成字符串再改回来，`\\\\d` 和 `\\d` 来回切，一次改坏就是
 * “日期永远抽不出来”，而界面上看不出来，得靠脚本才能发现。
 * 所以定下规矩：任何含反斜杠的正则都拆成字符类或用 String.fromCharCode
 * 拼装，从此这类 bug 绝迹。
 *
 * 【日期为什么在这里只抽不换算】
 * 这个文件负责“从原文里把可能的日期文本抓出来”，
 * 比如把“下周三”“三天内”“一个月后”原样抽出。
 * 具体换算（下周三 = 哪一天、三天内 = 哪一天）由 relativeDate.js 本地做。
 * 分开的原因：抓取靠模式匹配（快、可测），换算靠日历逻辑（需要基准日期、月份天数）。
 * 两者混在一起，改动一处容易连带影响另一处。
 *
 * 【模糊日期为什么必须触发 AI 兜底】
 * 抽出“明天”“下周三”这种文本但算不出具体日期，对用户来说等于“未识别”。
 * 用户看到“下周三”这个字符串也没法行事。所以 isRuleResultGood 判定
 * 模糊日期为“未抽到”，触发 AI 兜底（注：现在大多数相对日期本地能换算，
 * 只有 local 也算不出来时才真正兜底到 AI）。
 */

export const LF = String.fromCharCode(10);
export const CRLF = String.fromCharCode(13, 10);

// 周期说法与教学周：这些不是某一天要干什么，是按周期重复。
// 真实踩过坑：原文每周三下午三点在行政楼会议室召开例会，
// 抽出来是周三，本地换算成一个具体日期，界面显示得跟真截止一模一样，
// 用户以为那天要办事，实际上每周都开，没有那一天。
// 教学周第12周依赖校历，硬算出来是猜的，宁可空着。
// 匹配窗口尾部，也就是日期紧前面就是这些字。
// 真实踩过坑：抽出来的候选文本是周三，每字在候选区间之外，
// 第一版靠匹配候选文本开头来挡，永远发不中，
// 于是每周三前交一路走到末尾只剩一个候选的兜底，把周三返回了，
// 界面显示一个看起来跟真截止一样的日期。
// 同一条通知里既有每周三开会又有本月25日前交表时，
// 只扔掉周三这个候选，本月25日前面的窗口不含每，照常保留。
const RECURRING_DATE = new RegExp(
  "(?:每[逢隔个]?|第[0-9一二三四五六七八九十]+[ ]*(?:周|星期))[ ]*$"
);

// ---------- 日期 ----------

// 周几前缀：长前缀放前面，避免“下”抢在“下下”“下个”之前匹配。
// 支持“周三”“本周三”“这周三”“这个星期三”“下个星期三”“下一个星期三”“下下周三”等。
const WEEK_PREFIX_SRC =
  "(?:下下个星期|下下个|下下|下一个|下个星期|这个星期|这一个星期|下一个|本星期|下一周|下个|这个|这一个|本周|下|本|这)?";

const DATE_SOURCES = [
  // 2026-11-15 / 2026/11/15 / 2026年11月15日 / 2026.11.15
  { source: "([0-9]{4})[ ]*[-/年.][ ]*([0-9]{1,2})[ ]*[-/月.][ ]*([0-9]{1,2})[ ]*[日号]?", flags: "g" },

  // 11月15日 / 11月15号
  { source: "([0-9]{1,2})[ ]*月[ ]*([0-9]{1,2})[ ]*[日号]", flags: "g" },

  // 11/15 / 11-15（前后不接数字，避免匹配到时间或更长的数字串）
  { source: "(?<![0-9])([0-9]{1,2})[ ]*[-/][ ]*([0-9]{1,2})(?![0-9])", flags: "g" },

  // 周几：支持省略前缀（周三）、本周三、这周三、这个星期三、
  // 下周三、下个星期三、下一个星期三、下一周周三、下下周三、下下个星期三
  { source: WEEK_PREFIX_SRC + "[ ]*(?:周|星期)[ ]*[一二三四五六日天]", flags: "g" },

  // 相对日：今天 / 明天 / 后天 / 大后天 / 次日 / 隔天 / 即日
  { source: "(?:大后天|后天|明天|今天|次日|隔天|即日)", flags: "g" },

  // 本月25日 / 下月5日
  { source: "(?:本月|下月)[0-9]{1,2}[ ]*[日号]", flags: "g" },

  // 本月底 / 本月初 / 下月底 / 10月底（“底/初/末”必须有，不接受光秃秃的“本月”）
  { source: "(?:[0-9]{1,2}[ ]*月[底初末]|本月[底初末]|下月[底初末])", flags: "g" },

  // 过X天/日/周/个星期/个月/年，或 X天/日/周/个星期/个月/年后缀
  // 【为什么“个月”必须带“个”】
  // “三月之后”语义含糊（3月过完 vs 3个月后），不在这里识别月份长度，
  // 只识别“X个月后/内”这种带“个”的明确表达。
  // 【为什么后缀（内/后/之后等）不能省】
  // 单纯“三天”语义模糊，可能指“三天内”也可能指“三天后”，
  // 不在这里猜，只识别带“过”前缀或带后缀的完整说法。
  { source: "(?:过[0-9一二三四五六七八九十两]+(?:天|日|周|个星期|个月|年)|[0-9一二三四五六七八九十两]+(?:天|日|周|个?星期|个月|年)(?:之内|以内|内|之后|以后|后))", flags: "g" },

  // X周内 / X周后 / X个星期内 / X个星期后（无“过”前缀但有“个”）
  { source: "([0-9一二三四五六七八九十两]+)(?:周|个?星期)(?:之内|以内|内|之后|以后|后)", flags: "g" },

  // X个月内 / X个月后（“个”必须）
  { source: "([0-9一二三四五六七八九十两]+)个月(?:之内|以内|内|之后|以后|后)", flags: "g" },

  // X年内 / X年后（“个”可选，年和月份名不冲突）
  { source: "([0-9一二三四五六七八九十两]+)个?年(?:之内|以内|内|之后|以后|后)", flags: "g" },
];

// 残缺日期：光秃秃的“本周”“下月”等，对用户没有意义，不作为日期
const INCOMPLETE_DATE = new RegExp(
  "^(本周|这周|下周|本星期|这星期|下星期|本月|下月)$"
);

export function findDateCandidates(text) {
  const found = [];
  for (const { source, flags } of DATE_SOURCES) {
    const re = new RegExp(source, flags);
    let m;
    while ((m = re.exec(text)) !== null) {
      found.push({
        text: m[0].trim(),
        index: m.index,
        end: m.index + m[0].length,
        length: m[0].length,
      });
    }
  }
  // 按位置排序；同一位置保留更长的（例如“这个星期三”优先于“星期三”）
  found.sort((a, b) => a.index - b.index || b.length - a.length);
  const result = [];
  for (const d of found) {
    if (!result.some((k) => d.index < k.end && d.end > k.index)) result.push(d);
  }
  return result;
}

const DEADLINE_MARKERS = new RegExp(
  "(截止|截至|期限|之前|以前|前完成|前提交|前报送|前将|前上传|前交)"
);

/**
 * 从原文里选“用户要赶的那个日期”。
 *
 * 有截止标志（截止/截至/之前/前…）的日期优先；只有一个候选直接用它；
 * 多个候选又没有截止标志则返回 null——宁可不给，也不要随便挑一个。
 */
/**
 * 判断一个日期候选是否位于落款或者发文日期的位置。
 *
 * 为什么不能简单按只出现一次就不要来判断。
 * 请于六月二十日前交表这种只出现一次，但它是真的截止时间，必须保留。
 * 所以按位置判：日期所在行除了日期只剩单位名或者空，且在文首或文末的少数行内，视为落款。
 *
 * 覆盖的落款形态
 *   文末 单位独占一行 日期独占下一行
 *   文末 日期与单位同一行
 *   开头 第一行单位 第二行日期
 *   开头 日期与单位同一行
 */

// 单位名常见收尾特征
function looksLikeIssuerLine(line) {
  const t = line.trim();
  if (!t) return true;
  if (t.length > 25) return false;
  return new RegExp(
    "(处|部|办公室|办|学院|院|系|室|中心|公司|学校|大学|党委|团委|学生会|工会|学会|协会|委员会|秘书处|教研室)$"
  ).test(t);
}

function isSignatureDate(text, cand) {
  const lines = text.split(LF);
  let pos = 0;
  const lineRanges = [];
  for (const line of lines) {
    lineRanges.push({ start: pos, end: pos + line.length, line });
    pos += line.length + 1;
  }

  let hit = -1;
  for (let i = 0; i < lineRanges.length; i++) {
    const r = lineRanges[i];
    if (cand.index >= r.start && cand.end <= r.end) {
      hit = i;
      break;
    }
  }
  if (hit === -1) return false;

  const line = lineRanges[hit].line;
  const beforeOnLine = line.slice(0, cand.index - lineRanges[hit].start).trim();
  const afterOnLine = line.slice(cand.end - lineRanges[hit].start).trim();

  // 【截止词优先于落款判断】
  // 真实踩过坑：请于12月31日前将表交到教务处
  //   日期后面剩 前将表交到教务处，整段以处结尾，被 looksLikeIssuerLine 判成单位名，
  //   真截止日期被当落款扔掉，界面上日期是空的还不报错。
  // 所以先看日期前后有没有截止标志，有就一定是真截止，不论位置、不论后面是否像单位名。
  const aroundForDeadline = line.slice(
    Math.max(0, cand.index - lineRanges[hit].start - 15),
    Math.min(line.length, cand.end - lineRanges[hit].start + 15)
  );
  if (
    DEADLINE_MARKERS.test(aroundForDeadline) ||
    new RegExp("^[ ]*前").test(afterOnLine)
  ) {
    return false;
  }

  // 前后还有实质内容（非单位名）同样不是落款。
  // 只有这一行除了日期就只剩单位名或者空，才可能是落款。
  const beforeIsIssuer = beforeOnLine === "" || looksLikeIssuerLine(beforeOnLine);
  const afterIsIssuer = afterOnLine === "" || looksLikeIssuerLine(afterOnLine);
  if (beforeOnLine !== "" && !beforeIsIssuer) return false;
  if (afterOnLine !== "" && !afterIsIssuer) return false;

  // 位置约束：文首前 3 行或者文末后 3 行
  const lineCount = lines.length;
  const nearStart = hit <= 2;
  const nearEnd = hit >= lineCount - 3;
  return nearStart || nearEnd;
}

// 日期后面紧跟的截止说法。
// 【为什么要把时间也写进来】
// 真实踩过坑：请于11月5日下午5点前将报名表发至邮箱。比赛定于11月8日晚7点举行。
//   原来只看日期后面五个字，11月5日后面是下午5点前，五个字刚好被时间占满，
//   前字落在窗口外面，截止标志等于没看见，11月5日被跳过。
//   而11月8日后面是晚7点在大学生，同样没有标志，两个候选都没标志，
//   函数直接返回空，界面上日期是空的，全丢给模型去猜。
// 所以日期后面允许先夹一个时间点再接前字，窗口也放宽到十二个字。
// 【为什么要先截断到标点】
// 会议11月8日举行，请11月5日前交表。
//   11月8日后面十二个字是举行，请11月5日前，末尾正好有个前字，
//   不截断就会把开会日期误当成截止日，比不识别更糟。
const DEADLINE_AFTER_RE = new RegExp(
  "^[ ]*(?:(?:上午|下午|中午|晚上|晚|凌晨|早上|早晨|傍晚)[ ]*)?" +
    "(?:[0-9]{1,2}[ ]*[点时](?:[ ]*[0-9]{1,2}[ ]*分?)?(?:[ ]*半)?[ ]*)?" +
    "(?:之前|以前|截止|截至|前)"
);

function clauseAfterSlice(text, end) {
  let s = text.slice(end, Math.min(text.length, end + 12));
  const p = s.search(/[，。；;！？、\n]/);
  if (p !== -1) s = s.slice(0, p);
  return s;
}

// ---------- 改期句式 ----------
//
// 【要解决的原文】
//   原定11月8日的助学金评审会调整至11月9日19点00，地点改为行政楼B201会议室。
//   原定11月22日8点30的开幕式调整至11月23日9点00，地点改为体育馆主馆。
//   延期至11月30日17点00。
//   推迟到12月1日。
//   改为12月2日。
//
// 【为什么原来抽不出来】
// 11月9日前面是“调整至”，既不在 DEADLINE_MARKERS 里，也不在 EVENT_BEFORE_RE 里；
// 后面紧跟的是“19点00”这种时间，DEADLINE_AFTER_RE 要求时间之后还要再来一个截止词，
// 这里没有。所以 11/9 和 11/8 都判不出标志，两个下游都返回 null。
// 11/8 反而因为“原定”二字出现在前面，在别的地方可能被当成活动日。
//
// 【认定规则，宁缺勿滥】
// 只有出现下列改期引导词之一，且其后能找到一个日期候选，才认。
// 引导词之后到下一个候选之前的这段窗口必须“干净”：
//   不跨句末标点、不含第二个改期引导词、不含“原定/原计划/原安排”这类旧计划词。
// 否则判为没把握，不当改期处理，退回原逻辑。
// 这样原句里只有一个日期（例如只有“调整至11月9日”）时，
// 仍然只返回那一个日期，不会凭空造第二个。
const RESCHEDULE_LEAD = new RegExp(
  "(?:调整(?:至|到|为)|延期(?:至|到)|推迟(?:至|到)|顺延(?:至|到)|" +
    "改(?:为|至|到)|变更(?:为|至|到)|更新(?:为|至|到))[ ]*$"
);

// 旧计划词：出现在“原定/原计划…”里，代表后面的日期是作废的那一个。
// 只在扫描改期引导词之后的窗口时用来做刹车，不参与别的判断。
const OLD_PLAN_LEAD = new RegExp("(?:原定|原计划|原安排|原时间|原日程)");

export function findRescheduleDateCand(text, candidates) {
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    // 看紧邻候选起点之前的那一小段，是不是改期引导词。
    const nearBefore = text.slice(Math.max(0, c.index - 8), c.index);
    if (!RESCHEDULE_LEAD.test(nearBefore)) continue;

    // 引导词之前的这一小段窗口里，若夹着旧计划词或标点，说明这一处不是改写后的日期。
    // 窗口宽度用近邻段，不整句扫，避免把“原定11月8日”里的旧计划词误当刹车。
    const pre = text.slice(Math.max(0, c.index - 30), c.index);
    const cut = Math.max(
      pre.lastIndexOf("，"),
      pre.lastIndexOf("。"),
      pre.lastIndexOf("；"),
      pre.lastIndexOf(";"),
      pre.lastIndexOf(LF)
    );
    const window = cut === -1 ? pre : pre.slice(cut + 1);
    if (OLD_PLAN_LEAD.test(window) && !RESCHEDULE_LEAD.test(window)) continue;

    // 落款日期在新日期位置上也不能认，否则会把发文日当调整日。
    if (isSignatureDate(text, c)) continue;
    // 周期说法（每逢周一…）不能当调整日。
    if (RECURRING_DATE.test(text.slice(Math.max(0, c.index - 6), c.index))) {
      continue;
    }
    return c;
  }
  return null;
}

export function extractDeadlineCandidate(text) {
  const candidates = findDateCandidates(text).filter((c) => {
    if (INCOMPLETE_DATE.test(c.text)) return false;
    if (isSignatureDate(text, c)) return false;
    // 看紧邻候选起点前面那几个字，而不是看候选文本本身。
    const nearBefore = text.slice(Math.max(0, c.index - 6), c.index);
    if (RECURRING_DATE.test(nearBefore)) return false;
    return true;
  });
  if (candidates.length === 0) return null;

  // 【改期句式优先】原定X的…调整至Y，要认 Y，不要认 X。
  // 直接返回 Y 作为截止日期，避免 Y 因为后面紧跟时间而没有截止标志被跳过。
  const rescheduled = findRescheduleDateCand(text, candidates);
  if (rescheduled) return rescheduled;

  for (const d of candidates) {
    const before = text.slice(Math.max(0, d.index - 15), d.index);
    const after = clauseAfterSlice(text, d.end);
    // 再看日期紧前面是不是每或者第几周这类周期引导。
    // 每逢周一前交表会抽出周一，靠这里挡掉，不能当成截止日。
    const nearBefore = text.slice(Math.max(0, d.index - 6), d.index);
    if (
      new RegExp("(每|第[0-9一二三四五六七八九十]+[ ]*(?:周|星期))[ ]*$").test(
        nearBefore
      )
    ) {
      continue;
    }
    if (DEADLINE_MARKERS.test(before) || DEADLINE_AFTER_RE.test(after)) return d;
  }
  if (candidates.length === 1) return candidates[0];
  return null;
}

export function extractBareDayDeadline(text) {
  const re = /(?<![0-9月])([0-9]{1,2})[ ]*号/g;
  let match;
  while ((match = re.exec(text)) !== null) {
    const day = parseInt(match[1], 10);
    if (day < 1 || day > 31) continue;
    const end = match.index + match[0].length;
    const after = clauseAfterSlice(text, end);
    // 只认“23号晚上8点前”这类同时有钟点和截止标志的语境，
    // 3号楼、23号房间等地点表达不会进入这里。
    if (DEADLINE_AFTER_RE.test(after)) {
      return { text: match[0].trim(), index: match.index, end: end };
    }
  }
  return null;
}

function extractDeadline(text) {
  const d = extractDeadlineCandidate(text);
  return d ? d.text : null;
}

// ---------- 活动日期 ----------

// 活动或者会议的引导词，写在日期前面。
// 【为什么需要】
// 一条通知里常常有两个日期，前面那个是要赶的截止日，后面那个是活动举办日。
// 之前只有一个日期字段，举办日要么被当成截止日抢走，要么干脆没人管，
// 用户拿着通知还是不知道活动哪天办。这里把它单独抽出来。
const EVENT_BEFORE_RE = new RegExp(
  "(?:定于|定在|将于|计划于|拟于|安排在|比赛|大赛|活动|会议|评审会|评议会|" +
    "评委会|班会|讲座|培训|演出|仪式|典礼|开幕式|初赛|复赛|决赛|开赛|" +
    "展览|论坛|答辩|体检|面试|考试|报到|集合)[ ]*$"
);

// 举办类动词，写在日期后面，日期和时间之间允许夹一个时间点。
const EVENT_AFTER_RE = new RegExp(
  "^[ ]*(?:(?:上午|下午|中午|晚上|晚|凌晨|早上|早晨|傍晚)[ ]*)?" +
    "(?:[0-9]{1,2}[ ]*[点时](?:[ ]*[0-9]{1,2}[ ]*分?)?(?:[ ]*半)?[ ]*)?" +
    "(?:举行|举办|召开|进行|开始|开赛|开幕|开展|启动|上课|开课|报到|集合|" +
    "初赛|复赛|决赛|演出|放映|开馆|开放|答辩|面试|体检)"
);

/**
 * 抽活动或者会议举办的日子。
 *
 * 【宁缺勿滥】
 * 只有明确出现举办类说法才给值。拿不准就返回空，界面上不显示这一行，
 * 也比给一个错的日期强。
 *
 * 【为什么不返回和截止日同一天的那个】
 * 报名11月5日截止，会议11月5日下午3点开，这种情况界面上已经有一行11月5日了，
 * 再显示一行活动日期还是11月5日，看着像程序出错。所以同一天就不重复给。
 */
export function extractEventDateCandidate(text, deadlineCand) {
  const candidates = findDateCandidates(text).filter((c) => {
    if (INCOMPLETE_DATE.test(c.text)) return false;
    if (isSignatureDate(text, c)) return false;
    const nearBefore = text.slice(Math.max(0, c.index - 6), c.index);
    if (RECURRING_DATE.test(nearBefore)) return false;
    return true;
  });

  // 【改期句式优先】调整至的那天，如果和截止日期（此时就是同一个候选）不是同一天，
  // 且满足改期引导词，就认它为活动日。
  // 若改期后的日期就是截止日期（即 deadlineCand 就是那个调整后的日期），
  // 这里跳过，避免活动日与截止日重复造两个。
  const rescheduled = findRescheduleDateCand(text, candidates);
  if (
    rescheduled &&
    !(deadlineCand && rescheduled.index === deadlineCand.index) &&
    !(deadlineCand && deadlineCand.text === rescheduled.text)
  ) {
    return rescheduled;
  }

  for (const c of candidates) {
    if (deadlineCand) {
      if (c.index === deadlineCand.index) continue;
      if (deadlineCand.text === c.text) continue;
    }
    const before = text.slice(Math.max(0, c.index - 15), c.index);
    const after = clauseAfterSlice(text, c.end);
    if (EVENT_BEFORE_RE.test(before) || EVENT_AFTER_RE.test(after)) {
      return c;
    }
  }
  return null;
}

function extractEventDate(text, deadlineCand) {
  const c = extractEventDateCandidate(text, deadlineCand);
  return c ? c.text : null;
}

// ---------- 时间 ----------

/**
 * 抽具体时间。
 *
 * 【为什么要限搜索范围】
 * 真实踩过坑：请各学院于11月2日前将材料报送至中心。评审会定于11月3日晚7点举行。
 *   日期抽的是11月2日，时间却从全文里抓到晚7点，那是评审会的时间，
 *   界面上拼成11月2日19点，看着像那么回事，其实是两个日期的孩子拼在一起。
 * 所以给了截止日期就只在它前后这一小段里找时间，找不到就当没有。
 * 没有截止日期时保持原来的全文找法，不动老用例。
 */
// 分句边界。日期和时间必须落在同一小句里才算同源。
export const CLAUSE_SPLIT = /[，。；;！？、\n]/;

// ---------- 中文数字时间归一 ----------
//
// 【为什么要归一】
// 校园通知里写「下午两点半」「晚上七点」是常态，原三条正则只认阿拉伯数字，
// 这类写法全部抽空，界面上没有时间，也就没法生成日历提醒。
// 归一的做法是：进正则之前，把紧挨「点/时/分/半」的中文数字换成阿拉伯数字，
// 换完立刻走原来的匹配，原逻辑一行不改。
//
// 【为什么不整篇替换】
// 整篇换会碰到日期、楼号、序号里的中文数字，影响面收不住。
// 只在时间匹配的那一小段里换，且只在 extractTime 与区间扫描这两处换。

// 单个中文数字对照表。两与二同值。
const CJK_DIGIT = {
  一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
};

// 把一小段中文数字转成整数，转不了返回 null。
// 十位组合按「十几」「几十」「几十几」三种写法分别处理，
// 十点必须是十点，不能被算成一点。
function cjkNumToInt(s) {
  if (!s) return null;
  const d = CJK_DIGIT;
  if (s === "十") return 10;
  if (s.length === 2 && s[0] === "十" && d[s[1]] !== undefined) {
    return 10 + d[s[1]];
  }
  if (s.length === 3 && d[s[0]] !== undefined && s[1] === "十" && d[s[2]] !== undefined) {
    return d[s[0]] * 10 + d[s[2]];
  }
  if (s.length === 2 && d[s[0]] !== undefined && s[1] === "十") {
    return d[s[0]] * 10;
  }
  if (s.length === 1 && d[s] !== undefined) return d[s];
  return null;
}

// 【为什么不给「点」后面加允许清单】
// 试过一版只放行半分秒钟到至这类字，结果下午三点举行、晚上七点开始全被挡掉，
// 召回掉得比防住的误伤还多。这里改成与阿拉伯数字写法完全同一套口径：
// 三点要求和3点要求的处理一致，两条路都不做量词判断，避免同一条通知两种写法两个结果。
// 把中文数字时间换成阿拉伯数字时间，其余字符原样保留。
function normalizeCjkTimeDigits(str) {
  if (!str) return str;
  const CN_NUM = "[一二两三四五六七八九十]{1,3}";

  // 第一趟：点或时前面的中文数字。
  let out = str.replace(
    new RegExp("(" + CN_NUM + ")([ ]*[点时])", "g"),
    (m, num, tail) => {
      const v = cjkNumToInt(num);
      return v === null ? m : v + tail;
    }
  );

  // 第二趟：点或时后面的中文分钟数，比如十一点二十、两点一刻里的二十。
  out = out.replace(
    new RegExp("([点时][ ]*)(" + CN_NUM + ")([ ]*(?:分|半))", "g"),
    (m, head, num, tail) => {
      const v = cjkNumToInt(num);
      return v === null ? m : head + v + tail;
    }
  );

  return out;
}

/**
 * 取出日期所在的那一小句，只在里面找时间。
 *
 * 【为什么不能只按字数取窗口】
 * 真实踩过坑：报名截止11月5日，比赛定于11月8日晚7点开始。
 *   按字数前后各取一段，逗号后面的晚7点也被框进来了，
 *   截止日11月5日又挂上了19点，串台照旧。
 * 所以先按标点切出这一句，再在句子里找。句子本身太长才退化成按字数截断。
 */
export function timeScopeFor(text, cand) {
  // 改期句：起点直接挪到这个日期本身，往前一个字都不要。
  // 【为什么】真实踩过坑：原定11月22日8点30的开幕式调整至11月23日9点00，地点改为体育馆主馆。
  //   这一截没有逗号，往前回退二十个字把作废的 8点30 一起框进来，
  //   先匹配到的就是它，时间显示成 08:30。
  // 从 cand.index 起，作废时间落在窗口外，剩下的只有日期之后那段。
  if (RESCHEDULE_LEAD.test(text.slice(Math.max(0, cand.index - 8), cand.index))) {
    let end = text.length;
    for (let i = cand.end; i < text.length; i++) {
      if (CLAUSE_SPLIT.test(text[i])) {
        end = i;
        break;
      }
    }
    // 步长仍按 25 收口，与下面的普通路径一致，避免句子太长吞进来。
    if (end - cand.end > 25) end = cand.end + 25;
    return text.slice(cand.index, Math.max(end, cand.end));
  }

  let start = 0;
  for (let i = cand.index - 1; i >= 0; i--) {
    if (CLAUSE_SPLIT.test(text[i])) {
      start = i + 1;
      break;
    }
  }
  let end = text.length;
  for (let i = cand.end; i < text.length; i++) {
    if (CLAUSE_SPLIT.test(text[i])) {
      end = i;
      break;
    }
  }
  if (cand.index - start > 20) start = cand.index - 20;
  if (end - cand.end > 25) end = cand.end + 25;
  return text.slice(start, Math.max(end, cand.end));
}

export function extractTime(text, deadlineCand) {
  let scope = text;
  if (deadlineCand) {
    scope = timeScopeFor(text, deadlineCand);
  }
  // 归一只做在截好的小句上，原文一个字都不改，也不影响依据回查的下标。
  scope = normalizeCjkTimeDigits(scope);
  let m = scope.match(
    new RegExp(
      // 【为什么词表里要单独放一个晚字】
      // 真实踩过坑：晚7点里的晚不在原来的时段词表里，
      // 走上没有时段的那个分支，晚上七点被算成早上七点，差了十二个小时。
      // 长词要放在短词前面，晚上必须先于晚匹配。
      "(上午|下午|中午|晚上|晚|凌晨|早上|早晨|傍晚)[ ]*([0-9]{1,2})[ ]*[点时](?:[ ]*([0-9]{1,2})[ ]*分?)?(?:[ ]*半)?"
    )
  );
  if (m) {
    let h = parseInt(m[2], 10);
    let min = m[3] ? parseInt(m[3], 10) : /半/.test(m[0]) ? 30 : 0;
    if (/(下午|晚上|晚|傍晚|中午)/.test(m[1]) && h < 12) h += 12;
    if (/凌晨/.test(m[1]) && h === 12) h = 0;
    return String(h).padStart(2, "0") + ":" + String(min).padStart(2, "0");
  }
  m = scope.match(new RegExp("(?<![0-9])([0-9]{1,2})[ ]*[:：][ ]*([0-9]{2})(?![0-9])"));
  if (m) return String(parseInt(m[1], 10)).padStart(2, "0") + ":" + m[2];
  m = scope.match(new RegExp("([0-9]{1,2})[ ]*[点时](?:[ ]*([0-9]{1,2})[ ]*分?)?(?:[ ]*半)?"));
  if (m) {
    const h = parseInt(m[1], 10);
    const min = m[2] ? parseInt(m[2], 10) : /半/.test(m[0]) ? 30 : 0;
    return String(h).padStart(2, "0") + ":" + String(min).padStart(2, "0");
  }
  return null;
}

// ---------- 时间区间结束 ----------

// 时间区间里的连接符：英文短横线、中文一字线、中文长破折号、波浪号、全角波浪号、到、至。
// 【为什么单独列一张表而不写进字符类】
// 全角波浪号和中文一字线在源码里很容易被编辑器自动转成别的字符，
// 单独列在这里，将来出问题只看这一处。
const TIME_RANGE_DASH = ["-", "—", "–", "~", "～", "到", "至"];

// 带时段词的时间写法。时段词表与 extractTime 保持一致，
// 长词必须排在短词前面（晚上在晚之前）。
const TIME_AMPM_SRC =
  "(上午|下午|中午|晚上|晚|凌晨|早上|早晨|傍晚)[ ]*([0-9]{1,2})[ ]*[点时]" +
  "(?:[ ]*([0-9]{1,2})[ ]*分?)?(?:[ ]*半)?";

// 冒号时间：英文冒号或中文冒号。
const TIME_COLON_SRC = "(?<![0-9])([0-9]{1,2})[ ]*[:：][ ]*([0-9]{2})(?![0-9])";

// 点/时时间，无时段词。
const TIME_HOUR_SRC = "([0-9]{1,2})[ ]*[点时](?:[ ]*([0-9]{1,2})[ ]*分?)?(?:[ ]*半)?";

/**
 * 与 timeScopeFor 相同的切句逻辑，复写一份，避免回头改到 extractTime 的老路径。
 * 有日期候选就取它所在的那一小句；句太长按字数截断。
 */
function rangeScopeFor(text, cand) {
  if (!cand) return text;
  let start = 0;
  for (let i = cand.index - 1; i >= 0; i--) {
    if (CLAUSE_SPLIT.test(text[i])) {
      start = i + 1;
      break;
    }
  }
  let end = text.length;
  for (let i = cand.end; i < text.length; i++) {
    if (CLAUSE_SPLIT.test(text[i])) {
      end = i;
      break;
    }
  }
  if (cand.index - start > 20) start = cand.index - 20;
  if (end - cand.end > 25) end = cand.end + 25;
  return text.slice(start, Math.max(end, cand.end));
}

/**
 * 在一段文本的指定位置按顺序试三种写法，命中就返回
 * { h, min, ampm, end }，end 是匹配结束的绝对下标；都不中返回 null。
 *
 * 三种写法的优先级与 extractTime 一致：带时段词 → 冒号 → 点/时。
 * 但这里是“紧贴当前位置”匹配，所以统一加 ^ 锚定。
 */
function matchTimeAt(scope, from) {
  // 与 extractTimeRangeEnd 里的 scope 用同一套字符，避免下标错位。
  const rest = normalizeCjkTimeDigits(scope.slice(from));

  let m = rest.match(new RegExp("^" + TIME_AMPM_SRC));
  if (m) {
    const h = parseInt(m[2], 10);
    const min = m[3] ? parseInt(m[3], 10) : /半/.test(m[0]) ? 30 : 0;
    return { h, min, ampm: m[1], end: from + m[0].length };
  }

  m = rest.match(new RegExp("^" + TIME_COLON_SRC));
  if (m) {
    return {
      h: parseInt(m[1], 10),
      min: parseInt(m[2], 10),
      ampm: null,
      end: from + m[0].length,
    };
  }

  m = rest.match(new RegExp("^" + TIME_HOUR_SRC));
  if (m) {
    const h = parseInt(m[1], 10);
    const min = m[2] ? parseInt(m[2], 10) : /半/.test(m[0]) ? 30 : 0;
    return { h, min, ampm: null, end: from + m[0].length };
  }

  return null;
}

/**
 * 把 h/min/ampm 换算成 24 小时制的分钟数。
 * inheritAmpm 只在结束那头没写时段词时传入开始那头的时段词。
 *
 * 换算规则与 extractTime 对齐：
 *   下午/晚上/晚/傍晚/中午 且 h < 12 → h += 12
 *   凌晨 且 h === 12 → h = 0
 */
function toMinutes(h, min, ampm, inheritAmpm) {
  let hour = h;
  const tag = ampm || inheritAmpm || null;
  if (tag) {
    if (/(下午|晚上|晚|傍晚|中午)/.test(tag) && hour < 12) hour += 12;
    if (/凌晨/.test(tag) && hour === 12) hour = 0;
  }
  return hour * 60 + min;
}

function toHHMM(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const min = totalMinutes % 60;
  return String(h).padStart(2, "0") + ":" + String(min).padStart(2, "0");
}

/**
 * 抽时间区间的结束时间，例如“十四点到十六点”返回 16:00。
 *
 * 【为什么找不到就返回空，不猜】
 * 现在是给冲突判断供数的，结束时间错了比没有更糟：
 * 两个本该重叠的活动被判成不重叠，用户直接漏掉。
 * 所以连接符后面只要不是时间（日期、地点、标点），一律返回空。
 */
export function extractTimeRangeEnd(text, dateCand) {
  if (!text) return null;

  // 与 matchTimeAt 用同一套字符，先归一再做区间扫描，避免下标错位。
  const scope = normalizeCjkTimeDigits(rangeScopeFor(text, dateCand));

  // 找区间起点：从最左边开始扫，遇到第一个能匹配上的时间就算开始。
  // 不能只试 scope 开头，前面可能有“时间：”这类引导语。
  let startMatch = null;
  for (let i = 0; i < scope.length; i++) {
    // 只在可能的起始字符上尝试，避免每个字都跑三遍正则。
    if (!/[0-9一二三四五六七八九十上午下午中午晚上晚凌晨早晨傍晚]/.test(scope[i])) {
      continue;
    }
    const m = matchTimeAt(scope, i);
    if (m) {
      startMatch = m;
      break;
    }
  }
  if (!startMatch) return null;

  // 连接符前允许空格。
  let p = startMatch.end;
  while (p < scope.length && scope[p] === " ") p++;

  // 必须是一个连接符。
  let dash = null;
  for (const d of TIME_RANGE_DASH) {
    if (scope.startsWith(d, p)) {
      dash = d;
      break;
    }
  }
  if (!dash) return null;
  p += dash.length;

  // 连接符后允许空格。
  while (p < scope.length && scope[p] === " ") p++;

  // 连接符后必须紧跟时间，否则视为区间不成立，直接返回空。
  const endMatch = matchTimeAt(scope, p);
  if (!endMatch) return null;

  // 结束那头自己写了时段词就用它自己的，没写才继承开始那头的。
  const startMin = toMinutes(
    startMatch.h,
    startMatch.min,
    startMatch.ampm,
    null
  );
  const endMin = toMinutes(
    endMatch.h,
    endMatch.min,
    endMatch.ampm,
    startMatch.ampm
  );

  // 结束必须严格大于开始；相等或更小一律算无效（含跨午夜）。
  if (endMin <= startMin) return null;

  return toHHMM(endMin);
}
