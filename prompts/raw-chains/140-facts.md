本机现场统计的四个大模块顶层结构，行数来自 wc -l，函数名来自 grep 顶层声明。

app/lib/extractNotice.js 共 2418 行，对外导出 extractTimeRangeEnd 703 行，isNegatedMaterialItem 1398 行，extractNotice 2334 行。
按行段分布：1 到 767 日期与时间换算，包含 LF CRLF 常量与 findDateCandidates extractDeadline extractTime 等；768 到 1160 地点抽取，含 cleanLocation extractUnitLocation extractLocation；1161 到 2159 材料抽取，含 extractMaterials cleanMaterialItem isNegatedMaterialItem extractAudience 相关前置词表；2160 到 2418 受众与分类以及 extractNotice 汇总入口。

app/lib/noticeItems.js 共 1837 行，对外导出 STATUS_LABEL statusLabel getNoticeTimeType splitSentences classifySentence normalizeMaterials SUGGESTION_SOURCE_SYSTEM buildItems validateItems applyItemPatch。
按行段分布：1 到 490 分句分类与口语材料识别；491 到 884 材料归一化建议生成与事项命名；885 到 1617 buildItems 及各类兜底事项构造；1618 到 1837 validateItems 与 applyItemPatch。

app/lib/noticePatch.js 共 999 行，对外导出 isPatchSentence buildNoticePatch matchPatchTarget buildPatchReview applyPatch。
按行段分布：1 到 400 补充通知识别与字段抽取；401 到 755 buildNoticePatch 主体；756 到 999 目标匹配与对比应用。

app/page.js 共 1554 行，顶层纯函数 deriveTitle 53 行，makeId 62 行，filterNotices 73 行，sourceLabel 95 行，buildPendingItems 105 行，其余为 Home 组件内部状态与事件处理。

调用约束：scripts 目录有 46 条离线命令直接 import app/lib/extractNotice.js 与 app/lib/noticeItems.js，scripts/demo-check.mjs 还用 file:///D:/zhiban/app/lib/extractNotice.js 绝对路径导入。scripts/test-round6.mjs 与 test-round7.mjs 会读取 app/page.js 与 app/lib/noticeItems.js 的源码文本做静态断言，锁定若干函数名和代码片段。check-regex.mjs 扫描 app/lib 下所有 js 文件。
