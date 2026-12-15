# 2026-11-30 国赛阶段 A 与阶段 B 首轮

## 决策

- 用户选择 C 方案（换方向），目标国一，B 组前 15，约 91 分。
- 采用"保留内核换叙事"：新作品名 **知办 · 校园事务行动中枢**，官方方向 6 校园/垂直社区全栈 MVP 平台。
- 30 条真实通知用户确认可拿到。

## 阶段 A 完成

- README 头部定位改为"校园事务行动中枢"，补入国赛方向说明。
- 方案文档 `桌面/国赛分析与决策/换方向冲国一可行性方案.md` 标记阶段 A 已完成。

## 阶段 B 首轮：品牌文字改名（workbuddy 直接落位）

按用户"后续代码生成统一在 workbuddy 中进行"的要求，本轮**未走 ai-patch 调 DeepSeek**，由 workbuddy 依据提示词直接落位。这是迁移最小闭环的第一次实测。

- 提示词：`prompts/108-national-rebranding.md`，`npm run check:prompt` 合规，违规 0。
- 改动文件：`app/layout.js`、`app/welcome/page.js`、`app/components/SideNav.js`、
  `app/components/WelcomeScreen.js`、`app/components/NoticeInput.js`、`README.md`。
- 改动性质：仅界面显示文字，业务逻辑零改动。
- 新叙事：副标题"校园通知行动助手"→"校园事务行动中枢"；
  "把校园通知变成清晰行动"→"把校园事务变成能核对的办理路线"；欢迎页介绍改面向事务闭环。

## 验收结果

- `npm run check:prompt`：合规通过，违规 0。
- `npm run build`：exit 0，编译成功，5 个页面生成。
- 生产服务 HTTP 200；`/welcome` 实际渲染"校园事务行动中枢"4 次、"把校园事务变成能核对的办理路线"1 次，旧叙事 0 命中。
- 双分辨率截图：`docs/screens/2026-11-30-164`（1920×1080）、`165`（1280×720），目视确认无重叠裁切。
- 全量离线测试：`test:round7` 130/2、`test:route` 18/2、`test:patch` 25/1 失败。
  **已用 git stash 回退到改动前验证，三项在基线同样失败**，是日期基准随当前时间漂移导致的历史用例过期，
  与本次改名无关。按要求未改测试期望值洗绿，如实记录为待修基线问题。

## 迁移闭环结论

workbuddy 直接落位链路可用：提示词归档 → 直接改文件 → check:prompt → build → 浏览器渲染 → 双分辨率截图。
对话导出与旧链衔接尚需学生侧确认 workbuddy 的导出能力，本轮未验证。

## 待办

- 阶段 B 剩余：确认 workbuddy 对话导出格式，与 `prompts/` `ai-out` `replies` 旧链衔接。
- 阶段 C：30 条真实通知 + 5 人试用 + 六环节闭环 + 移动端。
- 基线三项失败用例已修复（见下）。

## 追加：日期基准注入修复（同日）

三项失败经 git stash 验证为改动前基线问题，根因是测试写死 2026 年 11 月、
生产代码用当前年份解析，当前 2026-11-30 导致日期滚到 2027。
按不改期望值原则，给生产函数加可选基准时间参数，测试注入固定时钟：

- `deadline.js` buildDeadlineDate 加第三参数 baseDate
- `noticeItems.js` buildItems 从 options 取 baseDate 并透传两处调用；
  validateItems 加第三参数（修掉全局替换引入的 baseDate 未定义回归）
- `routeEvents.js` buildRouteEvents 加第二参数 baseDate
- 测试 test-round7 / test-patch / test-route / test-round2 注入固定基准

修复过程中 test:items 曾因 validateItems 作用域 bug 回归，已定位修正。
最终验收：30 项校验脚本全绿，check:prompt 违规 0，build exit 0，生产服务 HTTP 200。
