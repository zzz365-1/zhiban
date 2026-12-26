import { LF, CRLF, findDateCandidates, findRescheduleDateCand, extractDeadlineCandidate, extractBareDayDeadline, extractEventDateCandidate, timeScopeFor, extractTime, extractTimeRangeEnd } from './extractNotice.time.js';
import { extractLocation } from './extractNotice.location.js';
import { extractMaterials } from './extractNotice.material.js';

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

// 对外导出集合与拆分前逐字一致
export { extractTimeRangeEnd } from './extractNotice.time.js';
export { isNegatedMaterialItem } from './extractNotice.material.js';
