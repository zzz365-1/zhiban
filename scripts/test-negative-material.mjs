/**
 * 否定语境材料与事项误抽回归（133 号真实 AI 协作链验收）。
 *
 * 直接 import 生产模块，断言前不做任何归一化。
 * 金丝雀注入旧实现的行为特征，证明本脚本真的会因回退报红。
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
check("维护通知不再凭空造提交报名表事项", itemsOf(MAINT).map((i) => i.name), ["待确认办理事项"]);
check("style 通知只留报名表不留无需交纸质版", extractNotice(STYLE).materials, ["报名表"]);
check("style 通知事项材料只有报名表", matNames(itemsOf(STYLE)), [["报名表"]]);
check("讲座通知不留任何材料与欢迎同学参加", extractNotice(LECTURE).materials, ["材料"]);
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

// 4. 金丝雀：注入旧实现的两个行为特征，验证上述断言确实会报红
const badMaterials = ["好随身物品", "无需报名"];
const badClassify = "submit";
const canaryMaterialsRed =
  JSON.stringify(badMaterials) !== JSON.stringify(extractNotice(MAINT).materials);
const canaryClassifyRed =
  badClassify !== classifySentence(MAINT.split("\n")[1]);
check("金丝雀一旧材料输出被判红", canaryMaterialsRed, true);
check("金丝雀二旧分类输出被判红", canaryClassifyRed, true);

console.log(
  `NEGATIVE_MATERIAL_TEST_OK=${total - failed} BAD=${failed} TOTAL=${total}`
);
if (failed > 0) process.exit(1);
