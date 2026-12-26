// 由 app/lib/extractNotice.js 机械搬迁而来，逻辑与原文一致。
import { LF } from './extractNotice.time.js';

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

export function hasActionWordInLocation(s) {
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

export function extractLocation(text) {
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
