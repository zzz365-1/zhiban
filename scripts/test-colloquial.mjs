import assert from "node:assert/strict";
import { buildItems } from "../app/lib/noticeItems.js";
import { extractNotice } from "../app/lib/extractNotice.js";

const BASE = new Date(2026, 10, 4, 8, 0, 0, 0);
const parse = (text) => buildItems(text, { publishedAt: BASE, baseDate: BASE });
let assertions = 0;
const check = (actual, expected, label) => {
  assertions += 1;
  assert.deepEqual(actual, expected, label);
};

{
  const items = parse("请各班完成虚构登记");
  check(items.length, 1, "无日期明确动作保留");
  check(items[0].date, null, "无日期不猜测");
  check(items[0].status.date, "not_mentioned", "无日期标原文未提及");
}
{
  const items = parse("借完资料的接龙");
  check(items.length, 1, "接龙生成一个事项");
  check(items[0].name.includes("接龙"), true, "接龙名称可理解");
  check(items[0].timeType, "deadline", "接龙是待办");
}
{
  const items = parse("今晚收虚构实验报告");
  check(items.length, 1, "收材料生成事项");
  check(items[0].name.includes("实验报告"), true, "事项名保留材料");
  check(items[0].materials.map((m) => m.name), ["虚构实验报告"], "收材料进入材料清单");
}
{
  const items = parse("请记得带上学生证");
  check(items.length, 1, "携带证件生成事项");
  check(items[0].materials.map((m) => m.name).includes("学生证"), true, "证件进入材料清单");
  check(extractNotice("请记得带上学生证").materials, ["学生证"], "通用材料栏不残留上字前缀");
}
{
  const items = parse("想参加虚构评选的同学现在告诉我");
  check(items.length, 1, "告诉我生成意向确认事项");
  check(items[0].date, null, "现在不擅自换算日期");
}
{
  const text = "部分同学需要搬寝室，具体地点还没确定";
  const items = parse(text);
  check(items.length, 1, "待定搬寝室保留准备事项");
  check(items[0].date, null, "待定安排不编日期");
  check(items[0].location, null, "待定地点不编地点");
  check(items[0].evidence.quote.length > 0, true, "口语事项保留原文依据");
  check(text.includes(items[0].evidence.quote), true, "依据确实来自原文");
}
{
  check(parse("收到文件").length, 0, "收到文件不是待办");
  check(parse("我校教师荣获虚构荣誉，特此通报。").length, 0, "表彰通报不造待办");
  check(parse("虚构系统已经上线运行，欢迎使用。").length, 0, "系统上线不造待办");
}
{
  const text = "请于11月5日下午5点前将虚构登记表交至虚构办公室。";
  const items = parse(text);
  check(items.length, 1, "正常路径不重复生成");
  check(items[0].date, "11月5日", "正常路径日期不变");
  check(items[0].time, "17:00", "正常路径时间不变");
  check(items[0].location, "虚构办公室", "正常路径地点不变");
}

console.log("校园口语零事项修复测试通过，" + assertions + " 条断言");
