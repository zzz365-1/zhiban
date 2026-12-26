# 公网可直接核验的十七条完整逐字 AI 会话原文

整理时间：2026-12-26。本目录公开十七条本机真实保存的多轮会话原文与对应单轮回复原文，均从开发期原始文件**原样复制**，不补写提问，不改写 AI 原话，不事后拼凑对话。早期 037–050 轮次没有留下逐字导出文件，仍按历史说明保留缺失状态，不补造。

## 一、十七条链与提交对应关系

| 链 | 逐字会话原文 | 对应提示词归档 | 对应 Git 提交 | 展示的真实协同过程 |
| --- | --- | --- | --- | --- |
| A | `051.json`（7 条消息） | `prompts/051-design-system-and-welcome.md` | `2657840` | 视觉规范底座与欢迎页生成，输出截断后要求只补剩余部分、不重复已有组件 |
| B | `058.json`（9 条消息） | `prompts/058-conflict-module.md` | `c8e7494` | 冲突提醒模块生成，多处截断续写与正则字符类约束纠偏 |
| C | `062.json`（5 条消息） | `prompts/062-pending-false-positive.md` | `f24b7fa` | 待定说法误判修复，本机回归失败后不改测试、不改期望，靠业务语义引导 AI 改实现 |
| D | `052b.json`（7 条消息） | `prompts/052b-workspace-overview-and-dialog.md` | `2657840` | 工作台与新增弹窗生成，拒绝占位组件并要求按真实数据字段重做 |
| E | `133-negative-material.json`（13 条消息，6 个往返） | `prompts/133-negative-material-context.md` | `e3cdede` | 否定语境材料误抽修复，六次真实往返递进，含两次本机红→绿纠偏与最终零回退 |
| F | `134-negative-generalization.json`（11 条消息，5 个往返） | `prompts/134-negative-generalization.md` | 第四轮升级提交 | 独立对抗反例驱动的泛化修补，五次真实往返，含一次 AI 误判归因被本机插桩更正、两轮回归报红不改期望按真实输出修实现，以及 `test-negative-material` 旧错误期望 `["材料"]` 的订正 |
| G | `135-material-invariant.json`（9 条消息，4 个往返） | `prompts/135-material-invariant-and-crlf.md` | 第五轮升级提交 | 事项层与抽取层材料不变量统一及 CRLF 覆盖率一致，四次真实往返，含三次本机红→绿纠偏与八个覆盖率关键数值硬断言 |
| H | `136-event-carry-material.json`（15 条消息，7 个往返） | `prompts/136-event-carry-material.md` | 第六轮升级提交 `1ea6155` | 活动事项显式携带物分配不变量，七次真实往返，含六次本机红→绿纠偏（宽松白名单残字、多 clause 并列、正则缺全局标志死循环、裸带口语覆盖） |
| I | `137-narrow-screen-layout.json`（7 条消息，3 个往返） | `prompts/137-narrow-screen-layout.md` | 第七轮升级提交 | 375px 窄屏导航两行两列与主链两行布局，三次真实往返，含浏览器实测按列填充致阅读顺序错乱后的按行网格纠偏 |
| J | `138-parse-stage-feedback.json`（7 条消息，3 个往返） | `prompts/138-parse-stage-feedback.md` | 第七轮升级提交 | 真实阶段式进度反馈，含批量循环 `baseOpts` 静态断言红→绿纠偏，保留单行声明与 `parseOne(t, baseOpts)` 字面调用 |
| K | `139-local-backup.json`（9 条消息，4 个往返） | `prompts/139-local-backup.md` | 第七轮升级提交 | 纯本机通知备份与恢复，含输出截断后单补接线与导出后旧错误残留的界面纠偏 |
| L | `140-module-split-boundary.json`（7 条消息，3 个往返） | `prompts/140-module-split-boundary.md`、`140-facts.md`、`140-facts-static.md` | 第七轮升级提交 | 大型核心模块保真拆分边界与迁移表，含 `source === "rule"` 锁定文本归属 `sourceLabel` 后原地保留的纠偏 |
| M | `141-notice-items-single-source.json`（7 条消息，3 个往返） | `prompts/141-notice-items-single-source.md`、`141-facts.md` | 第八轮升级提交 | 详情页事项清单回退与示例事项同源，含真实事项字段契约纠错与月日不带年份掉出待办窗口的红→绿纠偏 |
| N | `142-book-title-material.json`（5 条消息，2 个往返） | `prompts/142-book-title-material.md`、`142-facts.md` | 第八轮升级提交 | 成对书名号材料完整保留，含首轮只修一半、第二轮探边界发现第一项仍丢左书名号后的原文整串核对纠偏；首轮提示词因含书名号被 `check:prompt` 判违规，已改为纯逗号句号问号叙述后重发并原样归档 |
| O | `143-countdown-location-consistency.json`（3 条消息，1 个往返） | `prompts/143-countdown-location-consistency.md`、`143-facts.md` | 第八轮升级提交 | 机器抽取无年份月日不再滚入明年、dateOnly 自然日差统一与空地点不编造办理入口 |
| P | `144-metrics-and-icon.json`（3 条消息，1 个往返） | `prompts/144-metrics-and-icon.md`、`144-facts.md` | 第八轮升级提交 | 页面验证数字同步到 48 条评测集 24/48 与 30 条开发集分口径标注，并补站点矢量图标消除控制台 404 |
| Q | `145-welcome-preview-consistency.json`（3 条消息，1 个往返） | `prompts/145-welcome-preview-consistency.md`、`145-facts.md` | 第九轮升级提交 | 欢迎页预览材料归一化与时间尊重具体时刻未说明，老示例幂等刷新且保留用户自建通知，补首屏浏览器断言与双金丝雀报红 |
| R | `146-live-material-normalizer.json`（5 条消息，2 个往返） | `prompts/146-live-material-normalizer.md`、`146-facts.md`、`146-user-turns/p2.md` | 演示视频重录提交 | 现场生成独立材料名称归一化模块并经两轮本机实跑，第一轮 6 条基础断言、第二轮导出与 import 判断及 2 组边界断言共 8/8 通过 |
| R | `146-live-material-normalizer.json`（5 条消息，2 个往返） | `prompts/146-live-material-normalizer.md`、`146-facts.md`、`146-user-turns/p2.md` | 演示视频重录提交 | 现场生成独立材料名称归一化模块并经两轮本机实跑，第一轮 6 条基础断言、第二轮导出与 import 判断及 2 组边界断言共 8/8 通过 |

逐轮单回复原文见 `replies/` 目录（共 57 份），文件名与开发期 `.ai-out-*` 一一对应。链 E 的六份回复依次为 `.ai-out-133.md` 到 `.ai-out-133f.md`；链 F 的五份回复依次为 `.ai-out-134.md` 到 `.ai-out-134e.md`；链 G 的四份回复依次为 `.ai-out-135.md` 到 `.ai-out-135d.md`；链 H 的七份回复依次为 `.ai-out-136.md` 到 `.ai-out-136g.md`；链 I 三份为 `.ai-out-137.md` 到 `.ai-out-137c.md`；链 J 三份为 `.ai-out-138.md` 到 `.ai-out-138c.md`；链 K 四份为 `.ai-out-139.md` 到 `.ai-out-139d.md`；链 L 三份为 `.ai-out-140.md` 到 `.ai-out-140c.md`；链 M 三份为 `.ai-out-141.md` 到 `.ai-out-141c.md`；链 N 两份为 `.ai-out-142.md` 与 `.ai-out-142b.md`；链 O 一份为 `.ai-out-143.md`；链 P 一份为 `.ai-out-144.md`；链 Q 一份为 `.ai-out-145.md`；链 R 两份为 `.ai-out-146-p1.md` 与 `.ai-out-146-p2.md`。本机回传的 18 份追问原文分列于 `136-user-turns/` 与 `137-user-turns/` 至 `142-user-turns/`；链 R 的第二轮追问落在 `146-user-turns/p2.md`。

## 二、现场核验命令

```bash
git show --stat 2657840
git show --stat c8e7494
git show --stat f24b7fa
npm run test:round7
npm run check:prompt
```

会话文件的落盘时间与对应提交时间相隔数分钟，可结合 `git log --format='%h %ai %s'` 核对先后关系。

## 三、脱敏与真实性边界

1. 公开前对本目录全部 99 个文件做了逐字符扫描，真实姓名、真实群聊原文、本机绝对路径、API 密钥、真实手机号与身份证号均 0 命中。`051.json` 中的 `tushuguan@example.edu.cn` 是虚构测试通知里的示例域名，`062.json` 中的 13 位数字是测试时间戳常量，不是个人手机号。链 E 的 7 份新增文件与 `prompts/133-negative-material-context.md`、链 F 的 6 份新增文件与 `prompts/134-negative-generalization.md`、链 G 的 5 份新增文件与 `prompts/135-material-invariant-and-crlf.md`、链 H 的 15 份新增文件（含 `136-user-turns/` 下 6 份本机回传记录）与 `prompts/136-event-carry-material.md` 单独复扫亦为 0 命中。链 I 至链 L 新增的 28 份文件与 `prompts/137-narrow-screen-layout.md` 至 `prompts/140-module-split-boundary.md` 单独复扫为 0 命中。链 M 至链 P 新增的 18 份文件（含 `141-user-turns/` 与 `142-user-turns/` 下的本机回传追问）与 `prompts/141-notice-items-single-source.md` 至 `prompts/144-metrics-and-icon.md` 单独复扫为 0 命中。链 Q 新增的 3 份文件（`145-welcome-preview-consistency.json`、`145-facts.md`、`replies/.ai-out-145.md`）与 `prompts/145-welcome-preview-consistency.md` 单独复扫为 0 命中。链 R 新增的 5 份文件（`146-live-material-normalizer.json`、`146-facts.md`、`146-user-turns/p2.md`、`replies/.ai-out-146-p1.md`、`replies/.ai-out-146-p2.md`）与 `prompts/146-live-material-normalizer.md`、`scripts/live-material-normalizer.mjs` 单独复扫为 0 命中。链 R 新增的 5 份文件（`146-live-material-normalizer.json`、`146-facts.md`、`146-user-turns/p2.md`、`replies/.ai-out-146-p1.md`、`replies/.ai-out-146-p2.md`）与 `prompts/146-live-material-normalizer.md`、`scripts/live-material-normalizer.mjs` 单独复扫为 0 命中。
2. 本目录不改写任何一轮对话实质内容，也不对早期缺失的逐字导出做回补。
3. 原始会话 JSON 只保存 `role` 与 `content`，不含模型名、时间戳、token 用量或请求编号，因此不能仅凭 JSON 独立证明当时调用的具体模型名称；模型口径以技术文档的如实说明为准。
