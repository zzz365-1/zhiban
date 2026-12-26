/**
 * 事项层与抽取层材料口径不变量回归（135 号真实 AI 协作链验收）。
 *
 * 不变量：抽取层判为否定的材料不得进入事项名或事项材料；
 *         显式携带句的真实物品不得在事项层被静默丢弃。
 * 直接 import 生产模块，断言前不做任何归一化。
 * 金丝雀注入旧实现行为特征，证明本脚本真的会因回退报红。
 */
import { extractNotice } from "../app/lib/extractNotice.js";
import { buildItems } from "../app/lib/noticeItems.js";

let failed = 0;
let total = 0;

function check(name, actual, expected) {
  total += 1;
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) {
    failed += 1;
    console.log(`FAIL ${name}`);
    console.log(`  期望=${JSON.stringify(expected)} 实际=${JSON.stringify(actual)}`);
  } else {
    console.log(`PASS ${name}`);
  }
}

const PUB = "2026-12-26";
const NEG_CARRY =
  "关于报到的通知\n不用带一寸照片，需带学生证。";
const TOWEL =
  "关于户外活动的通知\n请携带毛巾参加活动。";
const COLLOQUIAL =
  "请带着虚构课程练习册，收练习册";
const NEG_THEN_POS =
  "关于实事的通知\n无需交纸质版，须交报名表。";
const SUBMIT =
  "关于提交材料的通知\n请提交放弃申请书和身份证复印件。";
const FIRE_DRILL =
  "演练定于12月9日下午3点在南区宿舍楼前集合，请全体同学携带毛巾参加。";

function itemsOf(text) {
  return buildItems(text, { publishedAt: PUB, analysis: extractNotice(text) });
}
function matNames(items) {
  return items.map((i) => (i.materials || []).map((m) => m.name));
}
function allItemNames(items) {
  return items.map((i) => i.name);
}

// 1. 第五轮复评反例一：否定材料不得进入事项名或事项材料
check("不用带一寸照片总清单只留学生证", extractNotice(NEG_CARRY).materials, ["学生证"]);
check("不用带一寸照片事项材料只有学生证", matNames(itemsOf(NEG_CARRY)), [["学生证"]]);
check("不用带一寸照片事项名不含一寸照片",
  allItemNames(itemsOf(NEG_CARRY)).every((n) => !n.includes("一寸照片")), true);
check("不用带一寸照片事项名是提交学生证", allItemNames(itemsOf(NEG_CARRY)), ["提交学生证"]);

// 2. 第五轮复评反例二：携带毛巾参加活动的事项材料不得为空
check("携带毛巾参加活动总清单切出毛巾", extractNotice(TOWEL).materials, ["毛巾"]);
check("携带毛巾参加活动事项材料含毛巾", matNames(itemsOf(TOWEL)).flat(), ["毛巾"]);
check("携带毛巾参加活动事项名不含活动整串材料",
  allItemNames(itemsOf(TOWEL)).every((n) => !n.includes("毛巾参加活动")), true);

// 3. 既有口语携带与并列不回退
check("带着练习册收练习册事项材料只留干净名", matNames(itemsOf(COLLOQUIAL)).flat(), ["虚构课程练习册"]);
check("先否定后肯定并列只留报名表", matNames(itemsOf(NEG_THEN_POS)).flat(), ["报名表"]);
check("放弃申请书与身份证复印件总清单防误伤", extractNotice(SUBMIT).materials, ["放弃申请书", "身份证复印件"]);

// 4. 第六轮复评旧反例：多动作通知里的显式携带物必须分配到活动事项
const drillItems = itemsOf(FIRE_DRILL);
check("消防演练总清单切出毛巾", extractNotice(FIRE_DRILL).materials, ["毛巾"]);
check("消防演练活动事项材料含毛巾", matNames(drillItems).flat(), ["毛巾"]);
check("消防演练活动事项材料状态为ok", drillItems.map((i) => i.status.materials), ["ok"]);
check("消防演练材料在原文中有依据",
  drillItems.every((i) => Array.isArray(i.evidence?.fields?.materials)), true);

// 5. 第八轮评审旧反例：成对书名号材料必须完整保留，孤立后缀不得单列
const BOOK_TITLE =
  "关于报送国家助学金申请材料的通知\n各学院：\n请各学院于12月27日下午5点前将《国家助学金申请表》和家庭经济困难证明复印件报送至学生资助管理中心A301办公室。评审会定于12月28日举行，具体安排另行通知。";
const BOOK_TITLE_TWO =
  "请于12月27日前填写《参与意向登记表》和《报名表》。";
check("助学金通知总清单保留完整书名号且不拆孤立复印件",
  extractNotice(BOOK_TITLE).materials,
  ["《国家助学金申请表》", "家庭经济困难证明复印件"]);
check("助学金通知事项名与事项材料保留完整书名号",
  [
    allItemNames(itemsOf(BOOK_TITLE))[0],
    matNames(itemsOf(BOOK_TITLE)).flat(),
  ],
  ["提交《国家助学金申请表》", ["《国家助学金申请表》", "家庭经济困难证明复印件"]]);
check("两项成对书名号材料都完整保留",
  extractNotice(BOOK_TITLE_TWO).materials,
  ["《参与意向登记表》", "《报名表》"]);

// 6. 金丝雀：注入旧实现的错误输出，确认上述断言会报红
const badNegMaterials = [["一寸照片"]];
const badTowelMaterials = [[]];
const badDrillMaterials = [[]];
const badBookMaterials = ["《国家助学金申请表", "家庭经济困难证明复印件"];
const canaryNegRed =
  JSON.stringify(badNegMaterials) !== JSON.stringify(matNames(itemsOf(NEG_CARRY)));
const canaryTowelRed =
  JSON.stringify(badTowelMaterials) !== JSON.stringify(matNames(itemsOf(TOWEL)));
const canaryDrillRed =
  JSON.stringify(badDrillMaterials) !== JSON.stringify(matNames(drillItems));
check("金丝雀一旧否定材料输出被判红", canaryNegRed, true);
check("金丝雀二旧携带材料空输出被判红", canaryTowelRed, true);
check("金丝雀三旧消防演练材料空输出被判红", canaryDrillRed, true);
check("金丝雀四旧书名号截断输出被判红",
  JSON.stringify(badBookMaterials) !==
    JSON.stringify(extractNotice(BOOK_TITLE).materials), true);

console.log(`MATERIAL_INVARIANT_TEST_OK=${total - failed} BAD=${failed} TOTAL=${total}`);
if (failed > 0) process.exit(1);
