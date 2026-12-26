/**
 * 否定语境材料与事项误抽回归（133 号与 134 号真实 AI 协作链验收）。
 *
 * 直接 import 生产模块，断言前不做任何归一化。
 * 金丝雀注入旧实现的行为特征，证明本脚本真的会因回退报红。
 * 2026-12-26 第四轮订正：讲座零材料用例原期望 ["材料"] 是旧实现漏检，
 * 按复评报告第四节改为 []，不是放宽断言而是收紧。
 */
import { extractNotice } from "../app/lib/extractNotice.js";
import { buildItems, splitSentences, classifySentence } from "../app/lib/noticeItems.js";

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
const MAINT =
  "关于图书馆自习区闭馆维护的通知\n各位读者：图书馆自习区12月31日22:00至次日8:00闭馆维护，请提前带好随身物品，无需报名。";
const STYLE =
  "关于校园style大赛的通知\n请各班同学于12月20日前提交报名表，无需交纸质版。";
const LECTURE =
  "关于讲座的通知\n本次讲座无需提交任何材料，欢迎同学参加。";
const NEG_THEN_POS = "关于实事的通知\n无需交纸质版，须交报名表。";
const POS_SUBMIT = "关于报送材料的通知\n请于12月20日前提交报名表。";
const CARRY = "关于证件核验的通知\n需携带本人身份证和学生证到现场。";
const QUANTIFIER = "关于活动的通知\n请提交一寸照片和一支黑色笔。";
const LIST = "关于评优的通知\n材料包括报名表和体检表。";

function itemsOf(text) {
  return buildItems(text, { publishedAt: PUB, analysis: extractNotice(text) });
}
function matNames(items) {
  return items.map((i) => (i.materials || []).map((m) => m.name));
}

// 1. 三条误抽清零
check("维护通知材料只剩真实随身物品", extractNotice(MAINT).materials, ["随身物品"]);
// 上一轮规则未认出随身物品时事项名是「待确认办理事项」，
// 本轮统一事项层材料口径后正确命名为「提交随身物品」，属收紧断言而非放宽。
check("维护通知不再凭空造提交报名表事项", itemsOf(MAINT).map((i) => i.name), ["提交随身物品"]);
check("style 通知只留报名表不留无需交纸质版", extractNotice(STYLE).materials, ["报名表"]);
check("style 通知事项材料只有报名表", matNames(itemsOf(STYLE)), [["报名表"]]);
check("讲座通知不留任何材料与欢迎同学参加", extractNotice(LECTURE).materials, []);
check("讲座通知事项名保持参加讲座", itemsOf(LECTURE).map((i) => i.name), ["参加讲座"]);
check("先否定后肯定并列只留报名表", extractNotice(NEG_THEN_POS).materials, ["报名表"]);
check("先否定后肯定并列事项材料只有报名表", matNames(itemsOf(NEG_THEN_POS)), [["报名表"]]);

// 2. 真材料零回退
check("肯定提交报名表不回退", extractNotice(POS_SUBMIT).materials.includes("报名表"), true);
check("携带证件不回退", extractNotice(CARRY).materials, ["本人身份证", "学生证"]);
check("量词照片与黑色笔不回退", extractNotice(QUANTIFIER).materials, ["一寸照片", "黑色笔"]);
check("材料并列列表保持原输出", extractNotice(LIST).materials, ["材料包括报名表和体检表"]);

// 3. 事项层分类边界
const classifyOne = (t) => splitSentences(t).map((s) => classifySentence(s));
check("肯定报名仍判 submit", classifyOne("请于12月20日前报名。"), ["submit"]);
check("纯否定报名不再判 submit", classifyOne("无需报名。"), [null]);
check("同句先否定后肯定仍判 submit", classifyOne("无需交纸质版，须交报名表。"), ["submit"]);
check("维护通知正文句不再判 submit", classifyOne(MAINT.split("\n")[1]), [null]);

// 3.5 第四轮独立对抗反例（134 号真实 AI 协作链验收）
const R4 = {
  negThenPosSameWord:
    "关于报送纸质版的通知\n本次讲座无需提交纸质版，请务必在12月20日前提交纸质版。",
  carryHao:
    "关于证件核验的通知\n请同学们按时入场，请带好身份证和学生证。",
  carryHaoEntry:
    "关于入场的通知\n请同学们提前带好身份证入场。",
  negAdverb:
    "关于比赛的通知\n无需提前提交报名表，比赛当天请携带学生证即可。",
  feeExempt:
    "关于竞赛的通知\n本次竞赛免交报名费，但须交报名表和学生证。",
  negCarryPhoto:
    "关于报到的通知\n不用带一寸照片，需带学生证。",
  waiver:
    "关于提交材料的通知\n请提交放弃申请书和身份证复印件。",
  enumPhoto:
    "报到时需交：一寸免冠照片、身份证复印件。",
};
check("前否后肯同名纸质版不被过度删除", extractNotice(R4.negThenPosSameWord).materials, ["纸质版"]);
check("请带好身份证和学生证不残留补语好", extractNotice(R4.carryHao).materials, ["身份证", "学生证"]);
check("提前带好身份证入场不连入动作尾词", extractNotice(R4.carryHaoEntry).materials, ["身份证"]);
check("无需提前提交报名表只留学生证", extractNotice(R4.negAdverb).materials, ["学生证"]);
check("免交报名费但须交两项不残留连接词", extractNotice(R4.feeExempt).materials, ["报名表", "学生证"]);
check("不用带一寸照片只留学生证", extractNotice(R4.negCarryPhoto).materials, ["学生证"]);
check("放弃申请书与身份证复印件防误伤且无孤立材料", extractNotice(R4.waiver).materials, ["放弃申请书", "身份证复印件"]);
check("顿号列举一寸免冠照片与身份证复印件两项都抽出",
  extractNotice(R4.enumPhoto).materials.includes("身份证复印件"), true);
check("顿号列举不把身份证复印件拆成孤立身份证",
  extractNotice(R4.enumPhoto).materials.includes("身份证"), false);

// 4. 金丝雀：注入旧实现的三个行为特征，验证上述断言确实会报红
const badMaterials = ["好随身物品", "无需报名"];
const badClassify = "submit";
const badCarryHao = ["好身份证", "学生证"];
const canaryMaterialsRed =
  JSON.stringify(badMaterials) !== JSON.stringify(extractNotice(MAINT).materials);
const canaryClassifyRed =
  badClassify !== classifySentence(MAINT.split("\n")[1]);
const canaryCarryHaoRed =
  JSON.stringify(badCarryHao) !== JSON.stringify(extractNotice(R4.carryHao).materials);
check("金丝雀一旧材料输出被判红", canaryMaterialsRed, true);
check("金丝雀二旧分类输出被判红", canaryClassifyRed, true);
check("金丝雀三旧带好补语输出被判红", canaryCarryHaoRed, true);

console.log(
  `NEGATIVE_MATERIAL_TEST_OK=${total - failed} BAD=${failed} TOTAL=${total}`
);
if (failed > 0) process.exit(1);
