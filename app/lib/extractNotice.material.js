// 由 app/lib/extractNotice.js 机械搬迁而来，逻辑与原文一致。
import { LF, CLAUSE_SPLIT } from './extractNotice.time.js';
import { hasActionWordInLocation } from './extractNotice.location.js';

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
  while (start < end && PUNCT_CHARS.includes(s[start])) {
    // 保护成对书名号的左括号：保留它，不向内跳过
    if (s[start] === "《") break;
    start++;
  }
  while (end > start && PUNCT_CHARS.includes(s[end - 1])) {
    // 保护成对书名号的右括号：保留它，不向外跳过
    if (s[end - 1] === "》") break;
    end--;
  }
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

export function extractMaterials(text) {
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
  return deduped.map((w) => {
    const prefixed = attachMaterialPrefix(w, noParens);
    // 【成对书名号右括号补齐】
    // 白名单补限定词能吃到《，但》在白名单词之外，会漏掉。
    // 若候选以《 开头、且 noParens 中该处紧跟》，把》补回，形成完整《名称》。
    if (prefixed && prefixed.startsWith("《") && !prefixed.endsWith("》")) {
      const at = noParens.indexOf(prefixed);
      if (at !== -1 && noParens[at + prefixed.length] === "》") {
        return prefixed + "》";
      }
    }
    // 【成对书名号统一还原】
    // 口径不一致的根源：白名单词根补限定词是否吃到《、是否被 30 字/刹车
    // 退回成纯词根，取决于前后文，不能保证候选区间一定含《。
    // 所以这里不分路径、不看候选自身带没带《，一律回原文核对：
    //   若原文里存在 《 + 该材料名 + 》 这种被成对书名号完整包住的写法，
    //   就返回带书名号的版本；否则原样返回，不动普通材料。
    // 【为什么用 indexOf 整串核对，不做字符串拼接 or startsWith 判断】
    //   拼接或只看开头会把不带书名号的材料误判；整串匹配要求
    //   《名称》四面紧邻，只有原文确实成对包着才命中，身份证复印件
    //   这类普通材料永远命中不了，不会被误伤。
    if (prefixed && prefixed.indexOf("《") === -1 && prefixed.indexOf("》") === -1) {
      const wrapped = "《" + prefixed + "》";
      if (noParens.indexOf(wrapped) !== -1) {
        return wrapped;
      }
    }
    return prefixed;
  });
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
