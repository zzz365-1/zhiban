import assert from "node:assert/strict";
import { buildItems } from "../app/lib/noticeItems.js";

const BASE = new Date(2026, 10, 4, 8, 0, 0, 0);
const parse = (text) => buildItems(text, { publishedAt: BASE, baseDate: BASE });
const names = (item) => (item?.materials || []).map((material) => material.name);
let assertions = 0;
const check = (actual, expected, label) => {
  assertions += 1;
  assert.deepEqual(actual, expected, label);
};

{
  const items = parse("明天上午第一节课前收虚构实验报告，请没交的同学尽快补交。");
  check(items.length, 1, "口语报告只生成一个事项");
  check(names(items[0]), ["虚构实验报告"], "报告名不吞截止时间");
  check(items[0].date, "2026年11月5日", "明天按来源日期换算");
}
{
  const items = parse("不要忘记带本，虚构课程上课前收");
  check(items.length, 1, "带本提醒只生成一个事项");
  check(names(items[0]), ["本"], "课程收材料说明不进入材料栏");
}
{
  const items = parse("请负责人转发这则虚构招募，感兴趣的同学尽快报名。");
  check(items.length, 1, "报名填表生成一个事项");
  check(names(items[0]), [], "报名动作不误当材料");
}
{
  const items = parse("要参加虚构活动的同学请填在线表格");
  check(items.length, 1, "填表行动生成一个事项");
  check(names(items[0]), ["在线表格"], "在线表格名称完整");
}
{
  const items = parse("请带着虚构课程练习册，收练习册");
  check(items.length, 1, "携带和收取不重复造事项");
  check(names(items[0]), ["虚构课程练习册"], "带着前缀不进入材料名");
}
{
  const text = "通知：本周六（11月7日）上午八点，大家在虚构报告厅集合参加选举。注意：1.携带身份证与选民证；2.携带一支黑色笔；";
  const items = parse(text);
  check(items.length, 1, "活动携带清单不拆成额外事项");
  check(items[0].kind, "event", "合并后仍是活动事项");
  check(names(items[0]), ["身份证", "选民证", "黑色笔"], "活动携带材料完整");
  check(items[0].status.materials, "ok", "活动材料状态可核对");
  check(items[0].date, "11月7日", "周几后的括号明确日期优先");
}
{
  const items = parse("虚构音乐节17点40到操场，有椅垫的带椅垫");
  check(items.length, 1, "口语音乐节只生成活动");
  check(items[0].kind, "event", "音乐节是活动");
  check(names(items[0]), ["椅垫"], "活动口语携带物品保留");
  check(items[0].date, null, "只有钟点不擅自补日期");
}
{
  const items = parse("没交一个虚构阅读课用的本儿，请自己送本儿，送到二教404");
  check(items.length, 1, "用途描述的笔记本只生成一个事项");
  check(names(items[0]), ["虚构阅读课本儿"], "用途描述保留为可理解物品名");
  check(items[0].location, "二教404", "用途描述不干扰房间定位");
}
{
  const items = parse("虚构手册在这周写完，周一收");
  check(items.length, 1, "裸周几行动可生成");
  check(items[0].date, "2026年11月9日", "裸周一按既有日历规则换算");
}
{
  const items = parse("想参评虚构奖学金的同学现在告诉我@所有人");
  check(items.length, 1, "意向确认仍生成");
  check(items[0].location, null, "告诉我和呼语不是地点");
}
{
  const items = parse("请这部分同学准备搬寝室，具体搬到哪里还没确定");
  check(items.length, 1, "待定搬寝室仍生成");
  check(items[0].location, null, "搬寝动作不是地点");
}
{
  const items = parse("明天老师查寝，请收拾好寝室");
  check(items.length, 1, "查寝只生成活动");
  check(items[0].location, "寝室", "原文明确寝室可作为查寝地点");
}
{
  const items = parse("没交虚构表格的同学请送到二教404");
  check(items.length, 1, "送材料生成一个事项");
  check(items[0].location, "二教404", "送到后的教学楼房间号可定位");
}
{
  const text = "11点50坐好，12点开始虚构宣讲，在成栋礼堂集合";
  const items = parse(text);
  check(items.length, 1, "宣讲只生成一个活动");
  check(items[0].time, "12:00", "开始动作紧邻时间优先于提前到场时间");
}
{
  const text = "1.请班委转发虚构文件，提醒全班同学完成虚构平台注册；\n2.账号认证后，请于11月8日20:00前完成5个项目内容填写。";
  const items = parse(text);
  check(items.length, 2, "编号列表已有日期事项时仍补独立前置行动");
  check(items.some((item) => item.name.includes("虚构平台") && item.name.includes("注册")), true, "前置注册行动名称保留");
  check(names(items[0]), [], "项目填写事项不误抽材料");
  check(items.every((item) => names(item).length === 0), true, "编号行动均不把完成动作当材料");
  check(items.some((item) => item.name.includes("项目内容")), true, "动词后置的项目填写名称完整");
}
{
  const items = parse("虚构文件这样命名，23号晚上8点前给我");
  check(items.length, 1, "明确日号截止生成一个事项");
  check(items[0].date, "2026年11月23日", "日号按来源月份换算");
  check(items[0].time, "20:00", "日号后的钟点保持");
}
{
  const items = parse("虚构文件这样命名，3号晚上8点前给我");
  check(items.length, 1, "过去日号仍保留事项");
  check(items[0].date, "3号", "过去日号不擅自顺延");
  check(items[0].status.date, "pending", "过去日号标待确认");
}
{
  const items = parse("周五5-6节补虚构形策课，教室1-220@所有人");
  check(items.length, 1, "单一周几补课生成活动");
  check(items[0].date, "2026年11月6日", "唯一明确周几可换算");
  check(items[0].location, "1-220", "教室标签后的房间号保留");
}
{
  const items = parse("11点50坐好，12点开始虚构宣讲，虚构校区成栋礼堂座位");
  check(items.length, 1, "校区礼堂宣讲生成一个活动");
  check(items[0].location.includes("成栋礼堂"), true, "校区礼堂名称可定位");
}
{
  const items = parse("请记得带上学生证");
  check(items.length, 1, "既有携带事项不回归");
  check(names(items[0]), ["学生证"], "学生证材料不回归");
  check(items[0].date, null, "无日期携带事项仍不猜日期");
}

console.log("解析正确率专项测试通过，" + assertions + " 条断言");
