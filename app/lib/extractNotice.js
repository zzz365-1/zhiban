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

const LF = String.fromCharCode(10);
const CRLF = String.fromCharCode(13, 10);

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

function findDateCandidates(text) {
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

function findRescheduleDateCand(text, candidates) {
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

function extractDeadlineCandidate(text) {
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

function extractBareDayDeadline(text) {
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
function extractEventDateCandidate(text, deadlineCand) {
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
const CLAUSE_SPLIT = /[，。；;！？、\n]/;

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
function timeScopeFor(text, cand) {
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

function extractTime(text, deadlineCand) {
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

// ---------- 地点 ----------

const LOCATION_KEYWORDS = [
  "办公室", "会议室", "报告厅", "教学楼", "实验楼", "综合楼", "大楼",
  "图书馆", "体育馆", "体育场", "运动场", "操场", "食堂", "宿舍",
  "活动室", "档案室", "实验室", "大厅", "门厅", "礼堂", "教室",
  "中心", "广场", "校区", "馆", "厅", "场", "楼", "室",
];

// 行政单位名结尾。
// 【为什么需要】真实踩过坑：无密钥跑一百条真实通知，地点有二十九条是空的，
// 空的里面绝大多数是行政单位名，报送至教务处考务科，交至财务处收费科，
// 到保卫处户籍科办理，签字后交回学院教务办，到教材科领取，校医院医保办。
// 而上面那张表里全是空间名词，一个处科室办部学院系都没有，
// 整句找不到关键词就直接返回空，等于这一类说法整类抽不到。
const UNIT_ENDINGS = [
  "办公室", "会议室", "教务办", "学工办", "学院", "系", "所", "中心", "站",
  "处", "科", "部", "办",, "团委"
];

// 结尾字后面紧跟这些字时，说明它其实不是单位名结尾。
// 【为什么需要】办会遇到办理和办法和办公和办事，处会遇到处理和处长和处的，
// 科会遇到科目和科研，部会遇到部门和部分，系会遇到系统和系列。
// 真实踩过坑：报名系统被当成单位名，凭空造出一个名系出来。
const UNIT_ENDING_BLOCKED_NEXT = {
  "办": "理法公事学",
  "处": "理长于的",
  "科": "目研学",
  "部": "门分",
  "系": "统列数",
};

// 提交和到达类动作词，只在它们后面找单位名，不整句乱找。
// 【为什么长词放前面】报送至必须先于报送匹配，否则送到会先把送字吃掉。
const UNIT_ACTION_SRC =
  "(?:报送至|报送|交至|交到|交于|交回|送回|报至|报到|提交至|发送至|送至|发至|送到|发送到|到|在|报)";

// 动作词和单位名之间可能夹的过渡成分，要丢掉。
// 【为什么】真实踩过坑：到所在学院教务办，所在两个字夹在中间。
const UNIT_LEAD_SKIP = ["所在", "各自", "本", "该", "其", "相关", "对应"];

// 单位名专用的动作词检查子集。
// 【为什么不直接用 ACTION_WORDS_FOR_LOCATION】那张表里含教育和培训和学习，
// 而单位名本身就带这些字，教师教育学院会被整条拒掉。
// 真实踩过坑：在教师教育学院A105举行，因为候选里含教育两个字被判成动作，
// 结果返回空，门牌号也跟着没了。这里只留与地点真正冲突的那些。
const UNIT_ACTION_BLOCK = [
  "开展", "举行", "举办", "排查", "检查", "整治", "施工", "装修",
  "闭馆", "闭园", "开放", "搬迁", "消毒", "检修", "维修", "改造",
  "建设", "清理", "整理", "调整", "召开", "参加", "进行",
];

function hasUnitActionWord(s) {
  for (const w of UNIT_ACTION_BLOCK) {
    if (s.indexOf(w) !== -1) return true;
  }
  return false;
}

/**
 * 动作词黑名单。
 *
 * 【为什么需要】
 * 真实踩过坑：原文“学校决定在全校范围内开展宿舍安全隐患大排查”，
 * 按“在……后面接地点”的规则，抽出来是“全校范围内开展宿舍”，
 * 明显不是地名，但界面上看不出错。
 * 更糟的是：这个假地点“不为空”，isRuleResultGood 以为本地已经搞定，
 * 不调 AI，结果截止日期也跟着没人修正——一处错连累两个字段。
 * 所以凡是地点候选里混着动作词，一律判为无效，让它变空，
 * 触发 AI 兜底去补。
 */
const ACTION_WORDS_FOR_LOCATION = [
  "开展", "举行", "举办", "进行", "排查", "检查", "组织", "安排",
  "召开", "参加", "参与", "完成", "落实", "推进", "实施", "部署",
  "启动", "发出", "印发", "宣传", "教育", "培训", "学习", "讨论",
  "总结", "评估", "核查", "抽查", "整治", "清理", "维修", "改造",
  "建设", "申报", "报送", "提交", "发放", "领取", "开会",
  "通报", "处理", "规定", "要求", "决定",
  // 补：设施状态与动作，防止整段被当成地点
  // 真实踩过坑：图书馆闭馆 被整段当地点，其实闭馆是动作不是地方
  "闭馆", "闭园", "开放", "开放时间", "装修", "施工", "停业",
  "整理", "调整", "搬迁", "消毒", "检修", "维护", "保养",
];

function hasActionWordInLocation(s) {
  for (const w of ACTION_WORDS_FOR_LOCATION) {
    if (s.includes(w)) return true;
  }
  return false;
}

function looksLikeTimeOrDateStart(s) {
  if (new RegExp("^[0-9]{4}[ ]*[-/年]").test(s)) return true;
  if (new RegExp("^[0-9]{1,2}[ ]*月[ ]*[0-9]{1,2}").test(s)) return true;
  if (new RegExp("^[0-9]{1,2}[ ]*[:：][ ]*[0-9]{1,2}").test(s)) return true;
  return false;
}

function cleanLocation(fragment) {
  if (!fragment) return null;
  let s = fragment.trim();
  if (!s) return null;

  if (new RegExp("[0-9]+[ ]*月[ ]*[0-9]+[ ]*[日号]").test(s)) return null;
  if (new RegExp("[0-9]+[ ]*[:：][ ]*[0-9]+").test(s)) return null;
  if (looksLikeTimeOrDateStart(s)) return null;

  // 先剥掉开头的时间段，再走后面的关键词截取。
  // 【为什么在这里剥】真实踩过坑：请未参加体检的同学于11月13日上午8点到11点到校医院三楼体检中心补检。
  // 在和至和到引导横扫时会从第一个到字后面开始取，拿到的是 11点到校医院三楼体检中心，
  // 时间前缀和地名粘在一起。只剥位于开头的时间表达，中间出现的时间不动，免得伤到地名本身。
  {
    let guard = 0;
    while (guard < 3) {
      const before = s;
      s = s.replace(
        new RegExp(
          "^[ ]*(?:上午|下午|中午|晚上|凌晨|早上|傍晚)?[ ]*" +
            "[0-9一二三四五六七八九十两]{1,2}[ ]*(?:[点时]|[:：])" +
            "(?:[ ]*[0-9]{1,2}[ ]*分?|[ ]*半)?" +
            "(?:[ ]*[-到至~][ ]*(?:上午|下午|中午|晚上|凌晨|早上|傍晚)?[ ]*" +
            "[0-9一二三四五六七八九十两]{1,2}[ ]*(?:[点时]|[:：])" +
            "(?:[ ]*[0-9]{1,2}[ ]*分?|[ ]*半)?)?" +
            "[ ]*(?:到|在|于|至)?[ ]*"
        ),
        ""
      );
      if (s === before) break;
      guard++;
    }
  }

  // 圆括号成对保留内部内容，不再在括号前截断。
  // 真实踩过坑：学院教学办公室（文科楼208）被截成 学院教学办公室（文科楼，
  // 门牌号和右括号都丢了。这里把圆括号整体摊平后再清洗。
  s = s.replace(new RegExp("[（(][^()（）]*[）)]", "g"), (mm) =>
    " " + mm.slice(1, mm.length - 1).trim() + " "
  );

  // 剥掉开头的在和季节这类修饰。
  // 【为什么需要】真实踩过坑：地点在本班自习教室，结果里前面挂着一个在字，
  // 抄到日历里读着别扭。冬季学生宿舍安全卫生检查这类写法，
  // 季节词会和地名粘在一起，也要剥掉，不然拿到的是冬季学生宿舍。
  s = s.replace(new RegExp("^[ ]*(?:在|于|至|到)[ ]*"), "");

  // 剥掉开头的改期引导词。
  // 【为什么需要】真实踩过坑：原定11月15日9点00的双选会调整至11月18日14点30，
  // 地点改为体育馆主馆。从地点引导词后面取到的是 改为体育馆主馆，
  // 界面上地点那一格显示成 改为体育馆主馆，读着别扭。
  // 改期引导词和地点名不可能是同一个东西，剥掉整词，只留后面的地名。
  // 只剥开头，地名中间出现这些字不动。
  s = s.replace(
    new RegExp("^[ ]*(?:调整(?:至|到|为)|延期(?:至|到)|推迟(?:至|到)|顺延(?:至|到)|改(?:为|至|到)|变更(?:为|至|到)|更新(?:为|至|到))[ ]*"),
    ""
  );
  s = s.replace(
    new RegExp("^[ ]*(?:冬季|夏季|春季|秋季|寒假|暑假|本次|本届|本期)[ ]*"),
    ""
  );

  // 截到“最后一个地点关键词”的结尾。
  // 【为什么不截到第一个】
  // 真实踩过坑：“学生资助管理中心A301办公室”，
  // 如果截到第一个“中心”，后半截“A301办公室”会丢。
  // 用户按“学生资助管理中心”跑一趟，到那儿发现还得再找一间办公室。
  // 所以要找到最靠后的地点关键词，把整个复合地名完整保留。
  // 所有关键词一起找最后一个（撤回多字与单字分组的写法）。
  // 【为什么不能分组】单字 厅 室 在 多功能厅 值班室 里就是真正的末位，
  // 分组会让它被 图书馆 管理中心 这类多字词抢先，把尾巴截掉。
  let bestEnd = -1;
  for (const kw of LOCATION_KEYWORDS) {
    let idx = s.indexOf(kw);
    while (idx !== -1) {
      const end = idx + kw.length;
      if (end > bestEnd) bestEnd = end;
      idx = s.indexOf(kw, idx + 1);
    }
  }
  if (bestEnd === -1) return null;

  // 末位后面若紧跟门牌号或者楼层号，继续延伸吃掉。
  // 真实踩过坑：文科楼208 在 楼 字处截断，门牌号 208 丢失。
  // 这里只吃紧贴的第一段门牌号，吃到就停，避免把后面的句子吞进来。
  // 从单次延伸改成有限次循环，并补上窗口和柜台这类结尾。
  // 【为什么】真实踩过坑：交到学生事务大厅三号窗口。
  // 关键词最右处是大厅的厅字，后面剩三号窗口，
  // 单次延伸只吃到三号，用户拿到学生事务大厅三号还得猜三号是门牌还是窗口。
  // 吃到有结尾词的一段就停，最多两段，免得把后面的句子吞进来。
  let extended = bestEnd;
  {
    let guard = 0;
    while (guard < 2) {
      const before = extended;
      const rest = s.slice(extended);
      const m = rest.match(
        new RegExp(
          "^[ ]*[0-9A-Za-z一二三四五六七八九十百]+" +
            "(?:[ ]*(?:号|层|楼|座))?" +
            "(?:[ ]*(?:窗口|柜台|室|厅|场|馆|台|口))?"
        )
      );
      if (m && m[0].trim() !== "") {
        extended += m[0].length;
      }
      if (extended === before) break;
      guard++;
    }
  }

  let candidate = s.slice(0, extended).trim();

  // 动作词判断放在整串上做，不在截断后再判。
  // 【为什么不先截断再判】真实踩过坑：全校范围内开展安全隐患大排查，
  // 若先把开展及后面切掉，剩下的全校范围内看着像个正常地点会被提前返回，
  // 后面真正的保卫处值班室就没机会被找到。整串判含动作词不干净就返回空，
  // 让上游继续往后找，才是想要的。
  if (candidate.length < 2 || candidate.length > 30) return null;
  if (hasActionWordInLocation(candidate)) return null;
  return candidate;
}

/**
 * 从一段候选里按最靠后的单位名结尾切出单位名。
 * 取最靠后而不是最靠前。
 * 【为什么不取最靠前】真实踩过坑：教务处考务科如果取到前面的处字，
 * 只剩教务处，后面的考务科丢了，用户跑到教务处还得再问考务科在哪。
 */
function cutUnitName(fragment) {
  if (!fragment) return null;
  let s = String(fragment).trim();
  if (!s) return null;

  // 动作词和单位名之间夹了别的内容时，截掉最后一个介词及它前面那段。
  // 【为什么】真实踩过坑：报送自查表至保卫处，自查表和至字夹在中间，
  // 不截的话返回的是自查表至保卫处。
  const cut = s.search(new RegExp("[至到在向]"));
  if (cut !== -1) s = s.slice(cut + 1).trim();

  let changed = true;
  while (changed) {
    changed = false;
    for (const w of UNIT_LEAD_SKIP) {
      if (s.indexOf(w) === 0) {
        s = s.slice(w.length).trim();
        changed = true;
      }
    }
  }
  if (!s) return null;

  let bestEnd = -1;
  for (const ending of UNIT_ENDINGS) {
    let idx = s.indexOf(ending);
    while (idx !== -1) {
      const end = idx + ending.length;
      const next = s.slice(end, end + 1);
      const blocked = UNIT_ENDING_BLOCKED_NEXT[ending];
      const isBlocked = blocked && next !== "" && blocked.indexOf(next) !== -1;
      if (!isBlocked && end > bestEnd) bestEnd = end;
      idx = s.indexOf(ending, idx + 1);
    }
  }
  if (bestEnd === -1) return null;

  // 结尾字后紧跟门牌号就继续吃掉。
  // 【为什么】真实踩过坑：在教师教育学院A105举行，
  // 只给教师教育学院的话门牌号没了，用户还得自己找教室。
  let extended = bestEnd;
  {
    const rest = s.slice(extended);
    const m = rest.match(new RegExp("^[ ]*[0-9A-Za-z]+"));
    if (m && m[0].trim() !== "") extended += m[0].length;
  }

  const candidate = s.slice(0, extended).trim();
  if (candidate.length < 2 || candidate.length > 30) return null;
  if (hasUnitActionWord(candidate)) return null;
  if (looksLikeTimeOrDateStart(candidate)) return null;
  return candidate;
}

/**
 * 在提交和到达类动作词后面找行政单位名。
 * 每条命中只取动作词之后到标点为止的一小段，再交给 cutUnitName 切，
 * 避免把整句话都吞进来。
 */
function extractUnitLocation(text) {
  const re = new RegExp(
    UNIT_ACTION_SRC + "[ ]*([^" + LF + "，。；;：:、]{2,20})",
    "g"
  );
  let m;
  while ((m = re.exec(text)) !== null) {
    const unit = cutUnitName(m[1]);
    if (unit) return unit;
  }
  return null;
}

/**
 * 兜底扫描复合地名：X楼/X层/... + 室/厅/场/馆。
 * 覆盖“三楼自习室”“大学生活动中心一层大厅”这类
 * 没有“在/于/地点：”引导语的情况。
 */
function scanCompound(text) {
  const re = new RegExp(
    "([0-9一二三四五六七八九十]+(?:楼|层|号|座)[一-龥A-Za-z0-9]{0,10}?(?:室|厅|场|馆))",
    "g"
  );
  let m;
  while ((m = re.exec(text)) !== null) {
    const c = m[1].trim();
    if (c.length < 3) continue;
    if (hasActionWordInLocation(c)) continue;
    if (looksLikeTimeOrDateStart(c)) continue;
    return c;
  }
  return null;
}

/**
 * 对太短的、无楼层前缀的地点，尝试补上原文里的楼层修饰。
 * 例：“自习室” → 在原文里找到“三楼自习室”，完整返回。
 */
function enhanceWithCompound(loc, text) {
  if (loc.length > 4) return null;
  if (new RegExp("[0-9一二三四五六七八九十]+(?:楼|层|号|座)").test(loc)) return null;

  const re = new RegExp(
    "([0-9一二三四五六七八九十]+(?:楼|层|号|座)[一-龥A-Za-z0-9]{0,10}?" + loc + ")",
    "g"
  );
  let m;
  while ((m = re.exec(text)) !== null) {
    const c = m[1].trim();
    if (hasActionWordInLocation(c)) continue;
    if (looksLikeTimeOrDateStart(c)) continue;
    return c;
  }
  return null;
}

function extractLocation(text) {
  // 引导词后面除了冒号也认逗号。
  // 【为什么】真实踩过坑：活动地点，大学生活动中心一楼大厅。
  // 从微信复制过来的通知常用逗号代替冒号，只认冒号时整条匹配不上，
  // 退到后面一楼大厅那截，前半截地名就丢了。捕获段里排除的标点不变，
  // 所以引导词后面那个逗号被引走，整段地名能完整取到。
  let m = text.match(
    new RegExp("(?:地点|地址|场地|会场)[ ]*[:：,，][ ]*([^" + LF + "，。；;]{2,40})")
  );
  if (m) {
    const loc = cleanLocation(m[1]);
    if (loc) return enhanceWithCompound(loc, text) || loc;
  }

    // 引导词后面什么都不写也认。
  // 【为什么】真实踩过坑：公示通知里常写成 地点行政楼A302，
  // 既没有冒号也没有逗号，只认标点的版本整条匹配不上，门牌号跟着一起丢。
  // 这里只取更短的一段，并且同样交给清洗去截，免得把后面的整句吞进来。
  m = text.match(
    new RegExp("(?:地点|地址|场地|会场)[ ]*([^" + LF + "，。；;：:、]{2,20})")
  );
  if (m) {
    const loc = cleanLocation(m[1]);
    if (loc) return enhanceWithCompound(loc, text) || loc;
  }

const verbRe = new RegExp("(?:在|至|到|前往)[ ]*([^" + LF + "，。；;]{2,40})", "g");
  let mm;
  while ((mm = verbRe.exec(text)) !== null) {
    const loc = cleanLocation(mm[1]);
    if (loc) return enhanceWithCompound(loc, text) || loc;
  }

  const yuRe = new RegExp("于[ ]*([^" + LF + "，。；;0-9]{2,40})", "g");
  while ((mm = yuRe.exec(text)) !== null) {
    const loc = cleanLocation(mm[1]);
    if (loc) return enhanceWithCompound(loc, text) || loc;
  }

  const compound = scanCompound(text);
  if (compound) return compound;

  // 行政单位名放在最后兜底。
  // 【为什么不放在前面】前面几条路径已经能抽到的都不该被抢，
  // 放在最后就只影响原本返回空的那些，现有用例一条都不会变。
  const unit = extractUnitLocation(text);
  if (unit) return unit;

  return null;
}

// ---------- 材料 ----------

const MATERIAL_WORDS = [
  "申请表", "报名表", "申请书", "承诺书", "推荐信", "介绍信",
  "名单", "表格", "复印件", "原件", "照片", "材料", "附件",
  "报告", "论文", "计划书", "简历", "身份证", "学生证",
  "选民证", "户口本", "工作证", "团员证", "党费证",
  "黑色笔", "签字笔", "黑色签字笔", "铅笔", "钢笔",
  "作品", "文件", "证明", "证件", "回执", "汇总表", "登记表",
  "身份证复印件", "学生证复印件", "户口本复印件",
  "一寸照片", "二寸照片", "一寸免冠照片", "二寸免冠照片",
  "免冠照片", "证件照",
];

// 材料词后面紧跟这些字，说明是地名的一部分，不是要交的东西。
// 例：图南楼报告厅 的 报告、第三会议室 的 会议，都不能当材料。
const MATERIAL_PLACE_NEXT = ["厅", "馆", "楼", "室", "中心", "处", "部", "会堂", "会"];

// 介绍讲解类语境词后面紧跟的内容，说的是“讲什么/涵盖什么”，不是“要交什么”。
const MATERIAL_CONTEXT_BLOCK = new RegExp(
  "(?:介绍|讲解|讲授|分享|涵盖|涉及|主题|内容|围绕|包括|包含|关于|讲解|解读)[ ]*$"
);

// 这些整词出现时一律不算材料：时间表/日程表/座位表等整表，以及代表/表现/表扬等非材料词。
const MATERIAL_FORM_BLOCK = new RegExp(
  "(?:时间表|日程表|课程表|座位表|排班表|值班表|流程图|代表|表现|表扬)"
);

// 贴在前面的限定词，命中时要连带前缀一起保留（纸质申请表 不能只给 申请表）。
const MATERIAL_PREFIX = ["纸质", "电子", "手写", "原件", "双面"];

// 向前补限定词时遇到这些字就停：动作、介词、标点、数量、时间。
// 真实踩过坑：体检报告被砍成报告，实习证明被砍成证明，
// 都是因为限定词从来没进过候选。补的时候必须有个刹车，
// 只收确定的安全字符，宁可少补一个字，也不要把整句话吞进来。
// 又踩过一次：还要带一支黑色笔 里的 还要带一支 被当成限定词一起补进来。
// 所以副词、动词、量词、数量一律进刹车表，只留真正的修饰名词在补词范围内。
const MATERIAL_LEAD_STOP = new Set([
  "，", "。", "；", ";", "：", ":", "、", "！", "？", "!", "?", " ", "\n",
  "的", "了", "和", "及", "与", "或", "并", "等", "请", "将", "把",
  "须", "需", "应", "向", "至", "到", "在", "于", "前", "后",
  "今", "明", "昨", "本", "下", "上", "次", "月", "日", "号",
  "点", "时", "分", "第", "各", "名", "位",
  // 副词与动词：这些东西不可能是材料名的一部分
  "还", "要", "带", "再", "另", "又", "共", "计", "是", "有", "为",
  "用", "从", "对", "给", "让", "使", "由", "被", "已", "未", "的",
  // 量词与数量：一支黑色笔 里的 支 不能进材料名
  "支", "张", "份", "个", "件", "套", "盒", "台", "部", "只", "条",
  "枚", "页", "瓶", "包", "块", "片", "一", "二", "两", "三", "四",
  "五", "六", "七", "八", "九", "十", "几", "多", "半",
]);

// 一句里出现这些动作词，就以动作为准，绕开上面的语境拦截。
const MATERIAL_ACTION_RESCUE = new RegExp(
  "(?:交|提交|报送|上交|递交|携带|附上|补交|填写|填报)"
);

const ACTION_RE = new RegExp(
  "(提交|报送|上交|递交|携带|准备|附上|提供|填写|打印|带|将|需|须|应|上传)"
);

const QUANTIFIER_CHARS = "支张份个本件套盒把台部只条枚页瓶包块片";
const NUMBER_CHARS = "0123456789一二三四五六七八九十两几";

const PUNCT_CHARS = "。，、；：！？.,;:!?（）()【】「」《》<>";

const LEADING_STOP_RE = new RegExp(
  "^(?:到|至|去|在|将|把|交|送|带|携|须|需|应|该|了|的|请|并|或)"
);

const TRAILING_PLACE_RE = new RegExp(
  "[到在至去](?:现场|学校|教室|办公室|会场|门口|大厅|前台|服务台|报到处|签到处|座位|位置)"
);

const HINT_WORDS = ["材料", "附件", "文件"];
const HINT_FOLLOW = ["：", ":", "包括", "如下", "有", "含"];

const RE_PAREN_CN = new RegExp("（[^（）]*）", "g");
const RE_PAREN_EN = new RegExp("[（(][^()（）]*[）)]", "g");

const HINT_PREFIX_PATTERNS = [
  new RegExp(
    "^(?:需带|需提交|需交|需提供|需附|请交|请提交|请携带|请带|提交|上交|递交|报送|携带|自备)?" +
    "(?:如下|以下|下面|下列)?" +
    "(?:材料|附件)" +
    "(?:如下|包括|有|含)?" +
    "[：:]"
  ),
  new RegExp(
    "^[到在至去][^，。；;：:]{1,15}?" +
    "(?:交|提交|报送|递交)" +
    "(?:如下|以下|下面|下列)?" +
    "(?:材料|附件)" +
    "(?:如下|包括|有|含)?" +
    "[：:]"
  ),
  new RegExp(
    "^(?:携带|自备|需带|须带|请带|另带|提交|上交|递交|报送|交|提供|附上)[：:]"
  ),
];

/**
 * 去掉材料清单开头的引导短语。
 *
 * 【为什么要循环多次】
 * 引导短语可能叠加，例如：
 *   “需带材料如下：” = “需带” + “材料” + “如下” + “：”
 * 单次正则替换只能去一层，循环几次直到不再变化，才能稳定清理干净。
 * 真实踩过坑：“需带材料如下：身份证”之前会返回“材料如下：身份证”，
 * 前面五个字全进材料清单了。
 */
function stripLeadingHints(text) {
  let t = String(text || "").trim();
  for (let i = 0; i < 3; i++) {
    const before = t;
    for (const re of HINT_PREFIX_PATTERNS) {
      t = t.replace(re, "").trim();
    }
    if (t === before) break;
  }
  return t;
}

/**
 * 去掉成对括号及其内容。循环 5 次处理嵌套。
 *
 * 【为什么必须在“分割”之前做，不能之后做】
 * 真实踩过坑：原文“携带身份证和选民证（今天会发到大家手里，大家填好保存好）”。
 * 如果先按逗号/顿号分割再清括号：
 *   分割 → “身份证和选民证（今天会发到大家手里” + “大家填好保存好）”
 *   两个碎片都带着没配对的半截括号，清括号清不掉，最后当成材料返回。
 * 所以顺序是：先清括号 → 再分割 → 再清洗每一项。
 */
function stripParentheses(text) {
  let result = String(text || "");
  for (let i = 0; i < 5; i++) {
    const before = result;
    result = result.replace(RE_PAREN_CN, "");
    result = result.replace(RE_PAREN_EN, "");
    if (result === before) break;
  }
  return result;
}

function trimPunctuation(s) {
  let start = 0;
  let end = s.length;
  while (start < end && PUNCT_CHARS.includes(s[start])) start++;
  while (end > start && PUNCT_CHARS.includes(s[end - 1])) end--;
  return s.slice(start, end);
}

/**
 * 非材料短语拦截表。
 *
 * 【为什么需要】
 * 真实踩过坑：关于研究生奖学金材料报送的通知，请于12月12日16点30前将成绩单和
 * 获奖证书复印件交至研究生院302室，逾期不再受理。
 * 材料候选里有一条按「交/提交/报送/携带…」动词抓后面整段、再按顿号逗号切项的路径，
 * 切完之后「逾期不再受理」成了一个独立候选，前面几道清洗规则都认不出它不是东西。
 * 这条路径是为了补白名单认不出的真材料才加的（毛巾、一支黑色笔靠它救回来），
 * 不能删，所以只能在清洗层加一道出口拦截：
 * 明显是「过期怎么办/去哪看/有疑问找谁」这类说明性说法，一律不当作材料。
 *
 * 【放最后定稿前】
 * 放在 cleanMaterialItem 的出口处判断，不管候选从哪条路径进来都能挡住。
 *
 * 【只挡整词，不做模糊匹配】
 * 这些词本身不会出现在任何真材料名里，按整词包含判定即可，
 * 不做前后缀拼凑，避免把含「通知」「放弃」字样的真表格误伤。
 */
const NON_MATERIAL_PHRASES = [
  "逾期不再受理",
  "逾期不候",
  "逾期不予受理",
  "恕不受理",
  "不予受理",
  "另行通知",
  "详见通知",
  "详见附件",
  "如有疑问",
  "如有异议",
  "后果自负",
  "视为放弃",
  "视为自动放弃",
  "自行承担",
  "责任自负",
  "过时不候",
];

function isNonMaterialPhrase(s) {
  if (!s) return false;

  // 【整词拦截：候选词本身就是「材料 / 附件 / 文件」这三个光秃秃的词】
  // 真实踩过坑：本次讲座无需提交任何材料 → 清掉「任何」后剩「材料」，
  //   不是任何要交的东西；关于提交材料的通知 的标题里也剩一个「材料」。
  // 为什么不能用 includes 把「材料」塞进 NON_MATERIAL_PHRASES：
  //   证明材料、申报材料、报名表材料 里都含「材料」，整串匹配会把真材料误杀。
  //  所以只做整词相等判断，不做包含判断。
  if (s === "材料" || s === "附件" || s === "文件") return true;

  for (const p of NON_MATERIAL_PHRASES) {
    if (s.includes(p)) return true;
  }
  return false;
}

// 否定语境前缀：候选开头紧贴这些字时，说明它来自「无需 / 不用 / 不必 …」这类否定句。
// 【为什么只认开头，不整串找】
//   真材料名里不会以否定副词开头。全程扫会误伤「放弃申请书」「不迟到承诺书」这类
//   以否定字样作材料名的情形，所以只做锚定开头判断。
// 与 NEGATION_BEFORE_RE 同一套口径：不用单字「免」，用完整否定写法。
const NEGATION_LEAD_RE = new RegExp(
  "^(?:无需|无须|不需要|不需|不必|不用|不得|免于|免交|免收|免除|免去)[ ]*"
);

// 否定句命中判定：在候选「开头」或「紧邻前方」出现否定引导词才算，
// 并且必须能看出这是一条被否定的提交/携带指令，而不是普通否定。
// 【为什么不做跨句搜索】
//   原文「无需提交任何材料，欢迎同学参加」里，候选「欢迎同学参加」前面隔着逗号，
//   不能因为同一段里有「无需」就一刀切掉整段；否则会把「否定句」后面的
//   正常列举项（如「无需交纸质版，须交报名表」）里的报名表连带删掉。
//   做法：只看候选前 12 个字以内、且不与候选之间存在句读标点的那一小段。
// 【单字「免」太宽，会误吃「免冠」「免试」「免修」】
// 真实踩过坑：一寸免冠照片、身份证复印件 → 免冠的「免」被当否定引导词，
//   把顿号后面的身份证复印件一并判成否定语境，白名单分支直接剔掉。
// 做法：把单字「免」换成明确的否定短词，且后面要么紧跟提交/携带类动词，
//   要么否定词本身已经含「免于/免交/免收/免除/免去」这类完整说法。
// 不用单字「免」，也不加「免试/免冠/免修」，避免把材料名本身当否定。
const NEGATION_BEFORE_RE = new RegExp(
  "(?:无需|无须|不需要|不需|不必|不用|不得)" +
    "[ ]*(?:提前|及时|马上|立刻|立即|再|另行|另外|务必|必须)?[ ]*" +
    "(?:提交|报送|上交|递交|携带|附上|提供|上传|交|带)?[ ]*" +
    "|(?:免于|免交|免收|免除|免去)" +
    "[ ]*(?:提前|及时|马上|立刻|立即|再|另行|另外|务必|必须)?[ ]*" +
    "(?:提交|报送|上交|递交|携带|附上|提供|上传|交|带)?[ ]*"
);

export function isNegatedMaterialItem(item, text) {
  if (!item) return false;
  // 情形 A：候选本身以否定词开头，如「无需报名」「无需交纸质版」。
  if (NEGATION_LEAD_RE.test(item)) return true;

  // 情形 B：候选紧邻前方（同一小句内）有否定引导词，
  // 如「无需提交任何材料」里的「任何材料」。
  //
  // 【为什么不能只看首次出现】
  // 真实踩过坑：本次讲座无需提交纸质版，请务必在12月20日前提交纸质版。
  //   同一个「纸质版」出现两次：前一次被「无需」否定，后一次是「请务必…提交」。
  //   原来 text.indexOf(item) 只找到前一次，判成否定语境，
  //   把后面真正要交的那次也连带删掉了，材料变成空。
  // 做法：枚举文本里候选的每一次出现，只要有一次其紧邻前方（同一小句、
  //   12 字内）不是否定引导词，就认为至少有一处是肯定语境，不剔除。
  let cursor = 0;
  let sawOccurrence = false;
  while (true) {
    const idx = text.indexOf(item, cursor);
    if (idx === -1) break;
    sawOccurrence = true;

    let start = idx;
    const back = Math.max(0, idx - 12);
    for (let i = idx - 1; i >= back; i--) {
      const ch = text[i];
      if (ch === "，" || ch === "。" || ch === "；" || ch === ";" ||
          ch === "！" || ch === "？" || ch === LF) {
        break;
      }
      start = i;
    }
    const prefix = text.slice(start, idx);
    if (!NEGATION_BEFORE_RE.test(prefix)) return false;

    cursor = idx + item.length;
  }
  if (!sawOccurrence) return false;

  // 所有出现都落在否定语境里，才判为误抽。
  return true;
}

/**
 * 清洗单个材料名。
 *
 * 处理顺序有讲究：
 *   1. 去引导短语（材料：、需带材料如下：）
 *   2. 去首尾标点
 *   3. 去开头数量词（一支 / 三份 / 1张）
 *   4. 去尾部“等”
 *   5. 截断尾部地点短语（到现场 / 在学校）
 *   6. 去尾部数量词（两张 / 三份）
 *
 * 第 3 步的数量词正则必须“数字 + 量词”成对出现。
 * 【为什么不能把量词写成可选】
 * 真实踩过坑：“一寸照片”的“一”是数字，“寸”不是量词，
 * 如果写成 `[数字]+[量词]?`，会匹配到“一”，把“寸照片”留给用户。
 * 改成 `[数字]+[量词]` 后，“一寸”整体不匹配，原样保留。
 */
function cleanMaterialItem(s, sourceText) {
  let t = String(s || "").trim();
  if (!t) return null;

  t = stripLeadingHints(t);
  if (!t) return null;

  // 【剥掉开头的携带类动词】
  // 真实踩过坑：还要带一支黑色笔到现场，被拆项拆成 还要带一支黑色笔，
  // 副词和动词一起留在材料名里。剥掉之后再由下面的量词规则去掉一支。
  // 只剥确定的动词与它前面的副词，材料名本身不会被切。
  // 【连接词与情态词都要保留】
  // 真实踩过坑：还要带一支黑色笔 → 改动八里现有「还|再|另|又|同时」那一前缀
  //   被改动 B 的「请|务必|必须|需|须|应」覆盖掉了，「还要带」没剥掉。
  // 这里把两组并成一组：连接词（还/再/另/又/同时/但/而/并/且）
  //  + 情态词（要/需/须/应/请/务必/必须）+ 可选的时间短语 + 提交/携带动词。
  // 只用确定的礼貌词/情态词/时间短语/提交动词，不建通用动作词黑名单。
  t = t.replace(
    new RegExp(
      "^(?:但(?:是)?|而|并|且|还|再|另|又|同时)*(?:要|需|须|应|请|务必|必须)*" +
        "(?:在)?(?:[ ]*[0-9一二三四五六七八九十两]+[ ]*[月日号寸天号点时:：/0-9 ]*[前内])?" +
        "(?:要|需|须|应|请|务必|必须)*(?:携带|带上|带好|带着|带|附上|提供|提交|上交|递交|交)"
    ),
    ""
  );
  if (!t) return null;

  t = trimPunctuation(t);

  t = t.replace(
    new RegExp("^[" + NUMBER_CHARS + "]+[" + QUANTIFIER_CHARS + "]"),
    ""
  );

  t = t.replace(new RegExp("等$"), "");
  t = trimPunctuation(t.trim());

  const placeMatch = t.match(TRAILING_PLACE_RE);
  if (placeMatch && placeMatch.index > 0) {
    t = t.slice(0, placeMatch.index).trim();
    t = trimPunctuation(t);
  }

  t = t.replace(
    new RegExp("[" + NUMBER_CHARS + "]+[" + QUANTIFIER_CHARS + "]$"),
    ""
  );
  t = trimPunctuation(t);

  // 【句尾语气词是收尾不是材料名的一部分，在所有路径的出口统一剥】
  // 真实踩过坑：比赛当天请携带学生证即可 → 携带捕获段「学生证即可」，
  //   collectVerbListCandidates 的 afterVerb 剥了即可，但 extractCarryItems 这条
  //   不经过那里，学生证即可还是漏出来。
  // 做法：把剥即可放进 cleanMaterialItem 出口，任何路径进来都会清。
  for (let k = 0; k < 2; k++) {
    const beforeK = t;
    t = t.replace(
      new RegExp("(?:即可|就行|便可|就好|便好)[ ]*$"),
      ""
    ).trim();
    if (t === beforeK) break;
  }
  t = trimPunctuation(t);

  // 【动作与到达边界硬切】
  // 真实踩过坑：携带本人身份证和学生证到体育馆一层完成采集。
  // 按和字切成两段，后一段是「学生证到体育馆一层完成采集」，
  // 地点和动作全被当成材料名的一部分，界面上直接显示成一整句。
  // 做法：在单项里找第一个到达类介词或动作词，从这里一刀切断。
  // 只认明确的到达与提交动作，单字泛词一概不收，避免切坏材料名本身。
  {
    // 「入场 / 进场 / 到场」是到达类地点动作，后面跟的不是材料名的一部分。
    // 真实踩过坑：请提前带好身份证入场 → 抽出「身份证入场」。
    // 只加这几个明确的到达词，不动泛动作词表。
    const MATERIAL_BOUNDARY = new RegExp(
      "(?:到|至|前往|送达|送至|交至|交到|交回|提交|报送|上交|递交|完成|进行|入场|进场|到场|参加)"
    );
    const bm = t.match(MATERIAL_BOUNDARY);
    if (bm && bm.index > 0) {
      t = t.slice(0, bm.index).trim();
      t = trimPunctuation(t);
    }
  }

  if (t.length < 1 || t.length > 20) return null;
  if (LEADING_STOP_RE.test(t)) return null;

  // 出口拦截：说明性说法不是要交的东西。
  // 放在所有清洗之后、返回之前，任何路径进来的候选都会经过这里。
  if (isNonMaterialPhrase(t)) return null;

  // 否定语境拦截：候选以否定副词开头，或紧邻前方同一小句内是否定引导词，
  // 判为「无需…」「不必…」句式带出来的误抽项。
  // 只做窄判断，不动真材料名本身。
  if (isNegatedMaterialItem(t, sourceText || "")) return null;

  return t;
}

function isHintWordAt(text, word, idx) {
  if (!HINT_WORDS.includes(word)) return false;
  const after = text.slice(idx + word.length, idx + word.length + 4);
  for (const f of HINT_FOLLOW) {
    if (after.startsWith(f)) return true;
  }
  return false;
}

/**
 * 表/单/册结尾的名词型材料候选。
 *
 * 【为什么】体温监测表 这类说法认不出来，根源是白名单一个个列词列不全，
 * 而“表、单、册”本身是材料名的典型结尾。这里按“修饰成分 + 表|单|册”收词，
 * 不再依赖白名单枚举。
 *
 * 【必须避开的】时间表、日程表、座位表这类整表不是要交的材料，
 * 用 MATERIAL_FORM_BLOCK 整词拦掉。代表、表现、表扬不是材料，也一并拦掉。
 */
function collectFormEndingCandidates(text) {
  const candidates = [];
  const re = new RegExp("[一-龥A-Za-z0-9]{1,10}[表单册]", "g");
  let m;
  while ((m = re.exec(text)) !== null) {
    const word = m[0];
    if (MATERIAL_FORM_BLOCK.test(word)) continue;
    const last = word[word.length - 1];
    if (last !== "表" && last !== "单" && last !== "册") continue;

    // 先从整体命中里切出“结尾词之前的那段修饰成分”，再对修饰成分做截断。
    const body = word.slice(0, word.length - 1); // 去掉末尾 表/单/册
    let cut = 0;
    // 时间点、前将到至在于 都是“不是材料名本身”的分界。
    // 停住字表。只收确定安全的动作/介词/时间分界：
    //   带 送 交 到 至 在 于 前 将
    // 【绝不能加的字】报 —— “报名表”里的“报”一旦入表，会从后往前把它当成
    //   分界，报名表被截成“名表”。同理 申、登、汇 等构成材料名本身的字也不可加。
    //   新增任何字之前，先拿“报名表/申请表/体温监测表/学生证”这组用例验一遍。
    // 【为什么又把 前 和 将 放回去了】
    // 试过把 于 前 将 三个字一起去掉，结果
    // 请于11月5日下午5点前将纸质申请表报送至学生工作处 这条，
    // 从后往前一路切到时间点上，材料名变成 5点前将纸质申请表。
    // 实测下来只有 于 可以去掉，前 和 将 必须留着当刹车。
    // 报 仍然不能加，报名表会被从后往前切成名表，那次已经踩过。
    const STOP = "带送交到至前将";
    for (let i = body.length - 1; i >= 0; i--) {
      const ch = body[i];
      if (STOP.indexOf(ch) !== -1) {
        cut = i + 1;
        break;
      }
      // 时间点：数字后跟 点/时/分，截在数字前
      if (ch === "点" || ch === "时" || ch === "分") {
        let j = i - 1;
        while (j >= 0 && "0123456789一二三四五六七八九十两".indexOf(body[j]) !== -1) {
          j--;
        }
        cut = j + 1;
        break;
      }
    }
    let trimmedBody = body.slice(cut);

    // 若截断把“纸质/电子/手写/原件/双面”这类限定词切掉了，补回来。
    for (const p of MATERIAL_PREFIX) {
      const full = p + trimmedBody;
      if (full === body.slice(body.length - full.length) && trimmedBody.indexOf(p) !== 0) {
        if (full.length <= body.length && body.endsWith(trimmedBody)) {
          trimmedBody = full;
          break;
        }
      }
    }

    const finalWord = trimmedBody + last;
    if (finalWord.length < 2) continue;
    if (MATERIAL_FORM_BLOCK.test(finalWord)) continue;

    // 【祈使句前缀一律不收】
    // 真实踩过坑：请各实验室对照检查表完成自查。
    // 结尾词是检查表，前面那串祈使句被当成修饰成分一起收进来，
    // 抽出来的材料是「请各实验室对照检查表」，那是半句话不是材料。
    // 表内不放自查和检查，自查表这类真材料名不能被误删。
    if (
      new RegExp(
        "^(?:请|各|对照|按照|根据|完成|及时|做好|开展|组织|进行|发现|问题|整改|须|需|应|将|把)"
      ).test(finalWord)
    ) {
      continue;
    }

    const start = m.index + (word.length - finalWord.length);

    // 【表单结尾路径也要过出口否定判断与整词拦截】
    // 真实踩过坑：无需提前提交报名表 → 白名单路径已剔掉报名表，
    //   collectFormEndingCandidates 从「报名表」的表结尾重新抓了一条，
    //   直接 push 没过 isNegatedMaterialItem，报名表从这一路漏出来。
    // 用整篇原文做上下文（第二个参数传 text），与白名单路径同一套口径：
    //   否定判断按多次出现版本，整词拦截按 isNonMaterialPhrase。
    // 不动表单词表与截断刹车逻辑。
    if (isNegatedMaterialItem(finalWord, text)) {
      continue;
    }
    if (isNonMaterialPhrase(finalWord)) {
      continue;
    }

    candidates.push({ word: finalWord, start, end: m.index + word.length });
  }
  return candidates;
}

function collectMaterialCandidates(text) {
  const candidates = [];
  for (const word of MATERIAL_WORDS) {
    let idx = text.indexOf(word);
    while (idx !== -1) {
      if (isHintWordAt(text, word, idx)) {
        idx = text.indexOf(word, idx + 1);
        continue;
      }
      // 整表类（时间表/日程表/座位表…）和代表/表现/表扬 一律不收
      if (MATERIAL_FORM_BLOCK.test(word)) {
        idx = text.indexOf(word, idx + 1);
        continue;
      }
      const before = text.slice(Math.max(0, idx - 15), idx);
      const after = text.slice(
        idx + word.length,
        Math.min(text.length, idx + word.length + 10)
      );
      const context = before + after;
      const hasAction = ACTION_RE.test(before) || ACTION_RE.test(after);
      const hasOtherMaterial = MATERIAL_WORDS.some(
        (w) => w !== word && context.includes(w)
      );

      // 地名后缀拦截：材料词后面紧跟厅/馆/楼/室/中心/处/部/会堂 → 是地名，不是材料。
      // 【例外口子】同一句里出现交/提交/报送等动作词时，以动作为准，仍然收进来。
      // 请于11月9日前将简历交至就业指导中心 就是靠这条救回来的。
      let blocked = false;
      {
        const afterWord = text.slice(idx + word.length, idx + word.length + 2);
        for (const nx of MATERIAL_PLACE_NEXT) {
          if (afterWord.startsWith(nx)) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          const beforeWord = text.slice(Math.max(0, idx - 15), idx);
          if (MATERIAL_CONTEXT_BLOCK.test(beforeWord)) blocked = true;
        }
      }
      if (blocked) {
        // 动作救回：整句（到标点为止）里有动作词才算数
        const clauseStart = (() => {
          for (let i = idx - 1; i >= 0; i--) {
            if (CLAUSE_SPLIT.test(text[i])) return i + 1;
          }
          return 0;
        })();
        const clauseEnd = (() => {
          for (let i = idx + word.length; i < text.length; i++) {
            if (CLAUSE_SPLIT.test(text[i])) return i;
          }
          return text.length;
        })();
        const clause = text.slice(clauseStart, clauseEnd);
        if (!MATERIAL_ACTION_RESCUE.test(clause)) {
          idx = text.indexOf(word, idx + 1);
          continue;
        }
      }

      if (hasAction || hasOtherMaterial) {
        // 【向前补限定词】
        // 白名单只认得报告、证明这类词根，前面的限定词从来没进过候选，
        // 界面上就显示成报告和证明，用户不知道要交哪一份。
        // 做法：从命中起点向前最多吃六个汉字，遇到动作介词标点数量时间就停。
        // 只补一次，不递归。补出来的一段若含动作词，说明吃多了，退回只留词根。
        let start = idx;
        let guard = 0;
        while (start > 0 && guard < 6) {
          if (MATERIAL_LEAD_STOP.has(text[start - 1])) break;
          // 带上/带着/带好 都是一个完整动作，不能把上/着/好单独吃进材料名。
          // 真实踩过坑：请带好身份证 向前补限定词把「好」吃进来，抽出「好身份证」。
          const previousPair = text.slice(Math.max(0, start - 2), start);
          if (
            previousPair === "带上" ||
            previousPair === "带着" ||
            previousPair === "带好"
          )
            break;
          start--;
          guard++;
        }
        // 补出来的部分开头若是数量词，剥掉，体检报告不能变成一体检报告。
        const lead = text.slice(start, idx);
        const leadNoNum = lead.replace(new RegExp("^[" + NUMBER_CHARS + "]+"), "");
        start += lead.length - leadNoNum.length;

        const fullWord = text.slice(start, idx + word.length);
        const finalWord =
          fullWord.length > 30 ||
          hasActionWordInLocation(fullWord) ||
          LEADING_STOP_RE.test(fullWord)
            ? word
            : fullWord;
        const finalStart = finalWord === word ? idx : start;

        // 【白名单路径也要过出口否定判断】
        // 真实踩过坑：无需提前提交报名表 → 白名单命中「报名表」，直接 push，
        //   没过 cleanMaterialItem 出口的 isNegatedMaterialItem，报名表漏了出来。
        //   不用带一寸照片同理。
        // 做法：在 push 之前按同一套否定语境判断过滤，用整篇原文做上下文。
        if (isNegatedMaterialItem(finalWord, text)) {
          idx = text.indexOf(word, idx + 1);
          continue;
        }

        // 【光秃秃的「材料/附件/文件」在白名单路径也要拦】
        // 真实踩过坑：关于提交材料的通知 → 白名单命中「材料」直接 push，
        //   neg=false（不在否定句里），isNonMaterialPhrase 整词判断没跑，
        //   标题里剩一个孤立「材料」。
        // 只做整词相等，证明材料/申报材料不等于「材料」，保留。
        if (isNonMaterialPhrase(finalWord)) {
          idx = text.indexOf(word, idx + 1);
          continue;
        }

        candidates.push({
          word: finalWord,
          start: finalStart,
          end: idx + word.length,
        });
      }
      idx = text.indexOf(word, idx + 1);
    }
  }
  return candidates;
}

/**
 * 合并首尾相接的候选。
 *
 * 例：“身份证”[8,11] + “复印件”[11,14] → “身份证复印件”[8,14]。
 * 只在两个候选 end === start 时合并，中间有标点不会合并。
 * 这是“顿号列举的身份证复印件不能被拆开”那次的修法。
 */
function mergeAdjacentCandidates(candidates) {
  let list = [...candidates];
  let changed = true;
  while (changed) {
    changed = false;
    outer: for (let i = 0; i < list.length; i++) {
      for (let j = 0; j < list.length; j++) {
        if (i === j) continue;
        if (list[i].end === list[j].start) {
          const mergedWord = list[i].word + list[j].word;
          if (mergedWord.length <= 20) {
            const merged = {
              word: mergedWord,
              start: list[i].start,
              end: list[j].end,
            };
            list = list.filter((_, k) => k !== i && k !== j);
            list.push(merged);
            changed = true;
            break outer;
          }
        }
      }
    }
  }
  return list;
}

/**
 * 位置感知去重。
 *
 * 【为什么不用简单的 Set / includes 去重】
 * “身份证和身份证复印件”里，“身份证”出现了两次：
 *   一次独立（“和”之前），一次是“身份证复印件”的前缀。
 * 简单 Set 去重会让“身份证”只保留一次，但分不清是保留独立的那次还是前缀的那次。
 * 位置感知去重：候选的每次出现，如果完全落在某个更长候选的区间内，算被覆盖；
 * 只要有一次出现未被覆盖，就保留这个词。保留的词按首次出现位置排序。
 */
function dedupeCandidates(candidates) {
  const sorted = [...candidates].sort(
    (a, b) => b.end - b.start - (a.end - a.start)
  );
  const covered = [];
  const keptWords = [];

  for (const c of sorted) {
    if (c.start < 0 || c.end < 0) {
      if (!keptWords.includes(c.word)) keptWords.push(c.word);
      continue;
    }
    const isCovered = covered.some(
      (r) => c.start >= r.start && c.end <= r.end
    );
    if (isCovered) continue;
    covered.push({ start: c.start, end: c.end });
    if (!keptWords.includes(c.word)) keptWords.push(c.word);
  }

  const firstIndex = {};
  for (const c of candidates) {
    if (c.start < 0) continue;
    if (!(c.word in firstIndex) || c.start < firstIndex[c.word]) {
      firstIndex[c.word] = c.start;
    }
  }
  return keptWords.sort((a, b) => {
    const ai = a in firstIndex ? firstIndex[a] : Number.MAX_SAFE_INTEGER;
    const bi = b in firstIndex ? firstIndex[b] : Number.MAX_SAFE_INTEGER;
    return ai - bi;
  });
}

function extractCarryItems(text) {
  const results = [];
  // 【分支顺序决定匹配结果】
  // 真实踩过坑：请带好身份证 → 请带 两字分支排在 带好 前面，先把「请带」吃掉，
  //   捕获段从「好」开始，抽出「好身份证」。
  // 三字词「请带好 / 需带好 / 须带好 / 另带好」必须排在两字「请带 / 需带…」之前，
  // 这样「带好」整体被吃掉，「好」不会落进捕获段。
  const CARRY_RE = new RegExp(
    "(?:请带好|需带好|须带好|另带好|携带|自备|需带|须带|请带|另带|带上|带着|带好|带(?!领|来|队|头|好))[ ]*([^。；;" + LF + "]{2,200})",
    "g"
  );
  const SPLIT_RE = new RegExp(
    "[、，,]|以及|还有|另需|并带|还要带|还要|和|及|与"
  );

  let m;
  while ((m = CARRY_RE.exec(text)) !== null) {
    const cleaned = stripParentheses(m[1]);
    const parts = cleaned.split(SPLIT_RE);
    for (const p of parts) {
      const item = cleanMaterialItem(p, text);
      if (item && !results.includes(item)) results.push(item);
    }
  }
  return results;
}

/**
 * 抽取材料清单。三条路径合并，统一去重。
 *
 * 路径1：白名单扫描（在去括号文本上）
 * 路径2：携带动词清单（先清括号再分割）
 * 路径3：列举式（材料：A、B、C）
 *
 * 三条路径都会把命中位置记下来，最后走 mergeAdjacentCandidates + dedupeCandidates。
 * 不这样做，“身份证复印件”会因为白名单分别命中“身份证”和“复印件”而被拆开。
 */
/**
 * 材料词前面若贴着 纸质/电子/手写/原件/双面，把前缀一起带上。
 * 纸质申请表 不能只给 申请表。
 */
function attachMaterialPrefix(word, text) {
  for (const p of MATERIAL_PREFIX) {
    const full = p + word;
    if (text.indexOf(full) !== -1) return full;
  }
  return word;
}

/**
 * 提交类动词后面直接跟一串并列项时，把每一项都当材料候选。
 *
 * 【为什么需要】
 * 真实踩过坑：请交户口本复印件和家长知情同意书。
 * 白名单认得户口本和复印件，家长知情同意书不在任何词表里，第二项整个丢掉。
 * 所以这里按「提交动词 → 到句末 → 按顿号和以及还有和与拆项」兜一层，
 * 拆出来的每一项交给清洗函数处理，脏的会被它丢掉。
 *
 * 【为什么不认 包括 如下 那类引导词】
 * 那类写法已经有清单分支在管，两个入口同时开容易重复也容易误伤。
 */
function collectVerbListCandidates(text) {
  const results = [];
  const re = new RegExp(
    "(?:交|提交|上交|递交|报送|携带|附上|提供|上传)[ ]*([^。" + LF + ";；]{2,120})",
    "g"
  );

  // 否定引导词。只用来判「这次匹配是不是落在否定句里」，
  // 与出口的 isNegatedMaterialItem 是两个用途，不合并。
  // 否定引导词与提交/携带动词之间允许夹一两个修饰副词，
  // 如「无需提前提交」「不用马上交」。只放行这几个明确副词，
  // 不做泛匹配，避免把「无需请假，请提交简历」这类跨小句误判。
  // 否定引导词与提交/携带动词之间允许夹一两个修饰副词（提前/马上…），
  // 否则「无需提前提交报名表」里动词紧邻前方的是「提前」不是否定词，判不中。
  // 「免」不用单字，与 NEGATION_BEFORE_RE 同一套口径。
  const NEG_BEFORE_VERB = new RegExp(
    "(?:无需|无须|不需要|不需|不必|不用|不得)[ ]*" +
      "(?:提前|及时|马上|立刻|立即|再|另行|另外|务必|必须)?[ ]*$" +
      "|(?:免于|免交|免收|免除|免去)[ ]*" +
      "(?:提前|及时|马上|立刻|立即|再|另行|另外|务必|必须)?[ ]*$"
  );
  // 每个小段自己是否带新的提交/携带类动作。词表与捕获段一致，不加不减。
  const NEW_ACTION = new RegExp(
    "(?:交|提交|上交|递交|报送|携带|附上|提供|上传)"
  );
  // 段内分隔符（与旧版切项一致）。
  const SEP = new RegExp("[、,，]|以及|还有|和|及|与", "g");

  let m;
  while ((m = re.exec(text)) !== null) {
    // 【关键】正则里动词在捕获组外，捕获组 m[1] 从动词之后才开始。
    // 所以「无需」这类否定引导词不在 body 里，而在 m.index 之前的原文里。
    // 这里按 m.index 往前回看 12 个字、遇到句读就停，判断动词前面
    // 紧邻处是不是否定引导词。
    //   无需提交任何材料 → m.index 指向「提」，往前是「…讲座无需」→ 命中
    //   无需交纸质版     → m.index 指向「交」，往前是「无需」→ 命中
    //   请提交报名表     → 往前是「请」→ 不命中
    const beforeStart = Math.max(0, m.index - 12);
    let before = text.slice(beforeStart, m.index);
    for (let i = before.length - 1; i >= 0; i--) {
      const ch = before[i];
      if (ch === "，" || ch === "。" || ch === "；" || ch === ";" ||
          ch === "！" || ch === "？" || ch === LF || ch === "、") {
        before = before.slice(i + 1);
        break;
      }
    }
    const isNegatedSegment = NEG_BEFORE_VERB.test(before);

    const body = stripParentheses(m[1]);

    // 【切出每个小段】与旧版切项用同一批分隔符，额外把每一小段在 body 内的
    // 原始文字留出来，用于判断「这段自己带没带新动作」。
    const segs = [];
    {
      let cursor = 0;
      let sm;
      SEP.lastIndex = 0;
      while ((sm = SEP.exec(body)) !== null) {
        segs.push(body.slice(cursor, sm.index));
        cursor = sm.index + sm[0].length;
      }
      segs.push(body.slice(cursor));
    }

    for (let i = 0; i < segs.length; i++) {
      const raw = String(segs[i] == null ? "" : segs[i]).trim();
      if (!raw) continue;

      // 【否定语境下的跨段裁切】
      //   整段否定时（动词前面是 无需/不必…），body 第一段是「被否定的那个
      //   宾语」（无需提交 [任何材料]），后面跨逗号吞进来的是邀请语或说明句。
      //   规则：
      //     第 0 段：整段的主干宾语，丢掉（它就在「无需提交」后面，
      //              本意是“不用提交它”）。
      //     第 i>0 段：只有自带新的提交/携带动作时才留下继续清洗
      //              （如「须交报名表」），否则整段丢弃。
      //   肯定语境（isNegatedSegment=false）下不做任何裁切，保持旧行为。
      if (isNegatedSegment) {
        if (i === 0) continue;
        if (!NEW_ACTION.test(raw)) continue;
        // 段内若含否定词，按主干处理，也丢（防御性，正常切不到）
        if (/(?:无需|无须|不需要|不需|不必|不用|不得|免于)/.test(raw)) {
          continue;
        }
      }

      // 【标题行不收】沿用原有规则
      if (new RegExp("^关于|通知$").test(raw)) continue;

      // 【截到小段自身自带的提交动词之后、只取宾语】
      // 真实踩过坑：无需提交纸质版，请务必在12月20日前提交纸质版。
      //   肯定小段『请务必在12月20日前提交纸质版』自带提交动作，前面留，
      //   但整段再交 cleanMaterialItem 时前面的引导又被剥了一遍，导致
      //   纸质版走不到。
      // 做法：小段里若出现提交/携带动词，只取动词之后到下一个分隔符为止的那段
      //   （即真正的宾语），再交给清洗。不新增动作词，复用原来的 NEW_ACTION。
      let segForClean = raw;
      {
        const na = raw.match(NEW_ACTION);
        if (na && na.index !== undefined) {
          let afterVerb = raw.slice(na.index + na[0].length);
          // 动词后允许夹「一下/一些」等量词，剥掉再取；
          // 到下一个句读/小段分隔符为止，避免把「即可」「欢迎…」并进来。
          afterVerb = afterVerb.replace(
            new RegExp("^[ ]*(?:一下|一些|点|些)?[ ]*"),
            ""
          );
          // 【换行必须写进字符类里】
          // 上一版写成 "[，。；;、！？]" + LF，拼完是「[标点]\n」——
          // 字符类只含标点，\n 在类外当字面换行，且没有量词，
          // 等价于「标点后面必须紧跟一个换行」才匹配。真实文本里标点后是中文，
          // search 永远返回 -1，并列串整段不切，顿号列举两项粘成一个候选。
          // 正确写法：LF 用变量拼进字符类，和标点处于同等地位。
          const cutIdx = afterVerb.search(
            new RegExp("[，。；;、！？" + LF + "]")
          );
          if (cutIdx !== -1) afterVerb = afterVerb.slice(0, cutIdx);
          // 句末语气词「即可 / 就行 / 便可」是收尾，不是材料名的一部分。
          afterVerb = afterVerb.replace(
            new RegExp("(?:即可|就行|便可|就好|便好)[ ]*$"),
            ""
          );
          afterVerb = afterVerb.trim();
          if (afterVerb) segForClean = afterVerb;
        }
      }

      // 【第二个参数传回整篇原文】
      //   cleanMaterialItem 出口的 isNegatedMaterialItem 要按原文找候选
      //   前置 12 字内的否定引导词。传 raw 会让出口看不见「无需」，
      //   「无需交纸质版」这类主干会漏出来。
      const item = cleanMaterialItem(segForClean, text);
      if (item) results.push(item);
    }
  }
  return results;
}

function extractMaterials(text) {
  const noParens = stripParentheses(text);
  let candidates = [];

  candidates = candidates.concat(collectMaterialCandidates(noParens));

  // 表/单/册结尾名词型材料（体温监测表 靠这条认出来）
  candidates = candidates.concat(collectFormEndingCandidates(noParens));

  const carryItems = extractCarryItems(text);
  for (const item of carryItems) {
    let idx = noParens.indexOf(item);
    if (idx === -1) {
      candidates.push({ word: item, start: -1, end: -1 });
    } else {
      while (idx !== -1) {
        candidates.push({ word: item, start: idx, end: idx + item.length });
        idx = noParens.indexOf(item, idx + 1);
      }
    }
  }

  // 提交类动词加并列项，用来补白名单认不出的那一项。
  const verbItems = collectVerbListCandidates(text);
  for (const item of verbItems) {
    let idx = noParens.indexOf(item);
    if (idx === -1) {
      candidates.push({ word: item, start: -1, end: -1 });
    } else {
      while (idx !== -1) {
        candidates.push({ word: item, start: idx, end: idx + item.length });
        idx = noParens.indexOf(item, idx + 1);
      }
    }
  }

  const listMatch = text.match(
    new RegExp(
      "(?:材料|附件)[ ]*(?:包括|如下|有|含|：|:)[ ]*([^" + LF + "。；;]{1,80})"
    )
  );
  if (listMatch) {
    const cleanedList = stripParentheses(listMatch[1]);
    const items = cleanedList
      .split(new RegExp("[、,，和及与]"))
      .map((s) => cleanMaterialItem(s, text))
      .filter(Boolean);
    for (const item of items) {
      let idx = noParens.indexOf(item);
      if (idx === -1) {
        candidates.push({ word: item, start: -1, end: -1 });
      } else {
        while (idx !== -1) {
          candidates.push({ word: item, start: idx, end: idx + item.length });
          idx = noParens.indexOf(item, idx + 1);
        }
      }
    }
  }

  const merged = mergeAdjacentCandidates(candidates);
  const deduped = dedupeCandidates(merged);
  return deduped.map((w) => attachMaterialPrefix(w, noParens));
}

// ---------- 面向对象 ----------

/**
 * 抽取面向对象。支持：
 *   1. 显式标签：面向/针对/参加对象/…
 *   2. @所有人 / @全体成员
 *   3. 群体短语：全体学生/全校学生/所有同学/所有人/各学院/各班级/
 *      2026级学生/本科生/研究生/全体学生/全校师生
 *
 * 【为什么“所有”要和“全体”“全校”并列】
 * 真实踩过坑：本地规则一开始只认“全体”“全校”，
 * 原文写“所有同学，都要参加”时抽不出来。
 * 而 AI 在摘要里写了“全体同学”——说明模型理解对了，
 * 只是本地词表没跟上。用户看着摘要写“全体同学”，
 * 面向对象那格却是空的，感觉程序在自相矛盾。
 */
function extractAudience(text) {
  const label = text.match(
    new RegExp(
      "(?:面向|针对|适用于?|参加对象|参会对象|活动对象)[ ]*[:：]?[ ]*([^" + LF + "，。；;]{2,30})"
    )
  );
  if (label) return label[1].trim();

  const at = text.match(new RegExp("@(所有人|全体成员)"));
  if (at) return at[1];

  const patterns = [
    "(全体[一-龥]{0,8}?(?:学生|师生|同学|教师|教职工|成员|人员|本科生|研究生|在校生))",
    "(全校[一-龥]{0,8}?(?:学生|师生|同学|教师|教职工|成员|人员|本科生|研究生|在校生))",
    "(所有[一-龥]{0,8}?(?:学生|师生|同学|教师|教职工|成员|人员|本科生|研究生|在校生))",
    "(所有人|所有同学|所有学生|所有师生|所有成员)",
    "(各[一-龥]{0,4}(?:学院|班级|班长|班|单位|部门|系|年级|支部|社团|宿舍))",
    "([0-9]{4}[ ]*级[一-龥]{0,8}?(?:学生|同学|本科生|研究生|班级))",
    "(本科生|研究生|全体学生|全校师生|全体师生)",
  ];
  for (const p of patterns) {
    const m = text.match(new RegExp(p));
    if (m) return m[1];
  }
  return null;
}

// ---------- 主入口 ----------

/**
 * 本地粗分类。只在模型没给分类时兜底。
 *
 * 【为什么词表按这个顺序排】助学金评审这类通知里既有评审也有会议，
 * 学生宿舍安全检查里既有安全也有宿舍，一个词会同时指向两个类别。
 * 顺序就是优先级，教务和后勤比行政具体，先判具体的，
 * 行政放最后收底，免得什么都落到行政。
 */
const CATEGORY_KEYWORDS = [
  // 行政里这几个词比教务和后勤都具体，放在最前面单独判。
  // 【为什么】诚信考试主题班会里有个考试，按教务先判会被判成教务，
  // 但它其实是要开的班会。助学金奖学金同理，不能因为提到了评审就落到别处。
  [
    "行政",
    ["班会", "青年大学习", "助学金", "奖学金", "资助"],
  ],
  [
    "教务",
    [
      "教务",
      "学籍",
      "选课",
      "考试",
      "成绩",
      "课表",
      "教材",
      "补考",
      "重修",
      "毕业",
      "学分",
      "培养方案",
      "实习",
      "论文",
      "四六级",
      "转专业",
      "评教",
    ],
  ],
  [
    "后勤",
    [
      "宿舍",
      "寝室",
      "食堂",
      "水电",
      "维修",
      "保洁",
      "门禁",
      "热水",
      "班车",
      "体检",
      "校园卡",
      "浴室",
      "空调",
      "供暖",
    ],
  ],
  [
    "活动",
    [
      "比赛",
      "大赛",
      "晚会",
      "讲座",
      "运动会",
      "社团",
      "文艺",
      "志愿服务",
      "征文",
      "演讲",
      "歌手",
      "篮球",
      "迎新",
      "辩论",
      "展演",
      "报告会",
    ],
  ],
  [
    "行政",
    [
      "报送",
      "汇总",
      "名单",
      "会议",
      "评审",
      "资助",
      "助学金",
      "奖学金",
      "团组织",
      "青年大学习",
      "档案",
      "考勤",
      "班会",
      "安全",
      "评优",
      "公示",
      "换届",
    ],
  ],
];

// 分类词的“后缀排除表”：命中分类词后往后看紧跟的两三个字，
// 若是地名/场所组成部分，则这次命中不算证据。
// 例：行政楼A302 的 行政、大学生活动中心 的 活动、第三会议室 的 会议。
const CATEGORY_BLOCK_NEXT = {
  行政: ["楼", "馆", "处", "大厅", "中心", "办公室", "会议室"],
  活动: ["中心", "室", "厅"],
  会议: ["室", "厅", "楼", "中心", "场"],
};

/**
 * 本地粗分类。命中分类词后往后看紧跟的两三个字，被挡就从这个词的下一次出现处接着找，
 * 都找不到才算这个词未命中，继续判下一个词。
 *
 * 【为什么要带位置】行政楼、活动中心、会议室里的行政/活动/会议是地名的一部分，
 * 不是通知性质。只看 indexOf 会被这些地名带偏，判出假的分类。
 */
function extractCategory(text) {
  if (!text) return null;
  for (const pair of CATEGORY_KEYWORDS) {
    const label = pair[0];
    const words = pair[1];
    for (const w of words) {
      let idx = text.indexOf(w);
      while (idx !== -1) {
        const after = text.slice(idx + w.length, idx + w.length + 3);
        const blocks = CATEGORY_BLOCK_NEXT[w];
        let isBlocked = false;
        if (blocks) {
          for (const nx of blocks) {
            if (after.startsWith(nx)) {
              isBlocked = true;
              break;
            }
          }
        }
        if (!isBlocked) return label;
        idx = text.indexOf(w, idx + 1);
      }
    }
  }
  return null;
}

export function extractNotice(text) {
  const clean = (text || "").split(CRLF).join(LF).trim();

  const result = {
    deadline: null,
    eventDate: null,
    eventTime: null,
    time: null,
    endTime: null,
    eventEndTime: null,
    location: null,
    materials: [],
    audience: null,
    category: null,
  };

  if (!clean) return result;

  let deadlineCand = extractDeadlineCandidate(clean);
  if (!deadlineCand) deadlineCand = extractBareDayDeadline(clean);
  result.deadline = deadlineCand ? deadlineCand.text : null;
  const eventCand = extractEventDateCandidate(clean, deadlineCand);
  result.eventDate = eventCand ? eventCand.text : null;
  // 【时间跟着改期走】
  // 原定11月22日8点30的开幕式调整至11月23日9点00。
  // 原来 eventCand 为 null，eventTime 直接 null；
  // deadlineCand 为 null 时 extractTime 全文找第一个时间，拿到的是作废的 8点30。
  // 现在：只要抽出改期后的日期，就用它的小句范围取时间；取不到就当没有，
  // 绝不能退到全文找第一个时间，那会把作废时间端上来。
  const rescheduledCand = findRescheduleDateCand(clean, findDateCandidates(clean));
  const oldEventTime = eventCand ? extractTime(clean, eventCand) : null;
  const reschedTime = rescheduledCand
    ? extractTime(clean, rescheduledCand)
    : null;

  // 【取不到就空，不许回退到作废时间】
  // 改期句的日期不是 eventCand，而是 rescheduledCand。
  // 上一版这里 eventCand 为 null 时就落到 reschedTime，
  // 而 reschedTime 的窗口收了作废的 8点30，于是填回 08:30。
  // 现在：有 eventCand 用 eventCand 的时间；否则，只有日期本身就是改期后的那个候选时
  // 才用 reschedTime（此时 timeScopeFor 已从该日期起算，作废时间不会进来），
  // 两个都不是就留空。
  if (eventCand) {
    result.eventTime = oldEventTime;
  } else if (
    rescheduledCand &&
    deadlineCand &&
    rescheduledCand.index === deadlineCand.index
  ) {
    result.eventTime = null;
  } else if (rescheduledCand) {
    result.eventTime = reschedTime;
  } else {
    result.eventTime = null;
  }

  if (deadlineCand) {
    result.time = extractTime(clean, deadlineCand);
  } else if (rescheduledCand) {
    // 改期句：活动时间放在 eventTime，截止时间这一格留空，不许串台。
    result.time = null;
  } else {
    result.time = extractTime(clean, null);
  }
  // 时间区间结束那一头也要跟着锚点走：
  // 改期句里 eventTime 有值但 eventCand 为 null，原来会拿 null 去全文扫区间，
  // 把旧区间（如 8点30-9点00）当新活动的结束时间。
  const eventAnchor = eventCand || (result.eventTime ? rescheduledCand : null);
  result.eventEndTime = result.eventTime
    ? extractTimeRangeEnd(clean, eventAnchor)
    : null;
  result.endTime = result.time
    ? extractTimeRangeEnd(clean, deadlineCand || rescheduledCand)
    : null;
  result.location = extractLocation(clean);
  result.materials = extractMaterials(clean);
  result.audience = extractAudience(clean);
  result.category = extractCategory(clean);

  if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
    console.log("[extractNotice] 输入：", clean);
    console.log("[extractNotice] 结果：", result);
  }

  return result;
}