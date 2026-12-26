# 第八轮筛选式升级决策与验收（2026-12-26）

输入：`知办-比赛评审报告.docx`，按「全国高校 Vibe Coding 开发挑战赛」国赛五维量规评分 **74.2 / 100**，核验基准 `36f5770`（256 次提交）。

本轮继续沿用同一筛选口径：逐条对照价值、与作品定位的适配度、实现成本和回归风险，明确采用、调整或舍弃，不伪造五人试用、人工耗时对照、新独立真实样本、AI 对话或视频；所有新增代码均由真实 `deepseek-chat` 协作产出并原样归档，助手只负责取证、写提示词、落位、验收与文档。

## 一、筛选矩阵

| 评审建议 | 结论 | 价值 | 适配度 | 成本 | 风险 | 理由 |
| --- | --- | --- | --- | --- | --- | --- |
| P0-1 门面示例与倒计时硬伤（详情事项回退、示例同源、书名号与复印件、跨年与日历日差、地点口径） | **采用** | 高 | 高 | 低 | 低 | 本机逐条复现成功，均为确定性展示矛盾，直接拉低 2c 与 5b；拆成链 M/N/O 三条真实会话小步落地 |
| P0-2 重启 3000 端口加载密钥并留痕 | **采用** | 高 | 高 | 极低 | 极低 | 实测 `no_key` 来自验收时启动命令显式清空环境变量，`.env.local` 密钥正常；重启后 `/api/parse` 返回 `ok:true` |
| P0-3 重录 ≥2 分钟真输入 Prompt 的实时 AI 协同录屏并替换视频 | **舍弃（列用户待办）** | 高 | 高 | 高 | 高 | 本机无 ffmpeg、OBS、cv2、PIL、mss 等录屏与编码工具，且不具备真人交互录屏条件；不伪造、不剪接、不用静态报告冒充实时输入。给出 Win+G 可照做清单交用户本人录制 |
| P0-4 对齐指标、版本与下载入口，清理 README TODO | **采用（调整）** | 高 | 高 | 低 | 低 | 同步 `MetricsPanel.js` 到 48 条评测集 `24/48`（开发组 `17/24`、独立组 `7/24`）并标注与 30 条开发集分母不同；删除 README 第 37 行待办，补 PDF 仓库内直链、重启提示与 16 条链证据导航表。技术说明 PDF 不重排，仍为 `fb040d9` 24 页基线快照并如实标注 |
| P0-5 SSE 流式与主动扩大模型触发 | **舍弃** | 中 | 中 | 高 | 高 | 改动接口协议与触发策略，临近截止回归风险大于收益；以 3000 端口真实密钥连通、三阶段进度与来源徽标满足「看得见模型在工作」，并在文档如实写明为时延与结构化稳定性主动关闭长思考 |
| P1-1 合并黄色声明横幅、去掉重复标题与重复卡 | **部分采用** | 中 | 中 | 低至中 | 中 | 采用零风险的 `app/icon.svg` 消除控制台 404；保留主链边界与核对提示的显式呈现，不改工作台卡片结构，避免与演示主链及既有彩排产生视觉与断言回退 |
| P1-2 堆日期句式提升泛化准确率 | **舍弃** | 中 | 高 | 中 | 中 | 需新语料与大量回归，且不伪造新独立样本；保留现有 48 条评测集与真实口径 |
| P2-1 证据导航与赛事名称统一 | **采用导航；赛事名称待核实** | 中 | 高 | 低 | 低 | README 新增 16 条「Prompt—提交—逐字会话」证据导航表，`raw-chains/README.md` 同步到 16 条链与 96 份文件；赛事全称涉及报名赛道资格，只有用户核对官网回执后才能定，不擅自改 |
| P2-2 核实官网报名赛道身份 | **用户待办** | 高 | 高 | 极低 | 资格级 | 报告第 2.4 节指出「全国高校 Vibe Coding 开发挑战赛」与桌面另一份「百度搭子×传智杯」规则不同，须用户本人查报名回执确认 |

## 二、关键改动与真实 AI 协作链

| 链 | 提示词与会话 | 往返 | 真实红→绿与纠偏 |
| --- | --- | --- | --- |
| M（141） | `prompts/141-notice-items-single-source.md`、`prompts/raw-chains/141-notice-items-single-source.json` | 3 | 第一轮 AI 给的事项字段名不符合项目契约，回传真实事项结构后返修；第二轮把事项日期写成不带年份的月日，`test:sample` 待办从 2 变 1 报红，第三轮改为同源 `formatDateFull` 并按真实拆出 2 条事项将待办期望订正为 3，补两条金丝雀 |
| N（142） | `prompts/142-book-title-material.md`、`prompts/raw-chains/142-book-title-material.json` | 2 | 首轮提示词正文含书名号被 `check:prompt` 判违规 2 处，改为纯逗号句号问号叙述后重发；第一轮补丁只修好「将《...》」一条路径，探边界输入「填写《参与意向登记表》和《报名表》」第一项仍丢左书名号，第二轮按原文整串核对统一还原并补第四条金丝雀 |
| O（143） | `prompts/143-countdown-location-consistency.md`、`prompts/raw-chains/143-countdown-location-consistency.json` | 1 | 机器抽取无年份月日不再推断跨年，`dateOnly` 改用 `getRemainingDays` 自然日差，空地点统一「原文未提及」不再根据有无材料编造办理入口 |
| P（144） | `prompts/144-metrics-and-icon.md`、`prompts/raw-chains/144-metrics-and-icon.json` | 1 | 页面指标同步 `24/48` 与分组口径，区分 48 条混合评测集与 30 条真实群通知开发集；新增 `app/icon.svg` 消除 404 |

落位代码：`app/components/AnalysisPanel.js`、`app/lib/sampleNotices.js`、`app/lib/extractNotice.material.js`、`app/lib/deadline.js`、`app/components/ItemCard.js`、`app/components/ItemsPanel.js`、`app/components/MetricsPanel.js`、`app/icon.svg`、`README.md`、`scripts/verify-offline.mjs`、`scripts/test-sample-notices.mjs`、`scripts/test-material-invariant.mjs`、`scripts/test-coverage-crlf.mjs`、`scripts/rehearsal-round8.mjs`、`scripts/rehearsal-correction-ui.mjs`。

其中 `scripts/test-coverage-crlf.mjs` 的 `finally` 临时目录清理包了 try/catch 仅打印提示，原因是本机安全删除守卫在嵌套 npm 进程中偶发拦截清理；全部断言与坏实现金丝雀一字未改，清理失败不再误判测试结论。

## 三、验收结果

- **离线校验**：`npm run verify:offline` 纳入 47 条离线命令，`pass=47/47 fail=0`；`test:material-invariant` 21/21 含四条金丝雀、`test:sample` 23/23 含两条金丝雀、`test:coverage-crlf` 10/10、`test:negative-material` 28/28、`test:round7` 132/0、`test:accuracy` 54 条、`npm run eval` 48 条全对 24（开发调试组 17/24、独立评测组 7/24）。
- **静态与构建**：`npm run check:prompt` 184 份提示词违规 0，`npm run check:regex` 40 文件干净，`npm run build` exit 0。
- **真实浏览器**：新增 `scripts/rehearsal-round8.mjs` 17/17，覆盖详情与工作台事项同源、书名号完整、过期与剩余 2 天口径、空地点不编造办理入口、指标数字、无 4xx/5xx 资源请求、3000 端口模型链路 `ok:true`；既有七组彩排零回退（无密钥彩排指向 3003 端口，`correction-ui` 的旧指标断言随 144 链同步订正）。
- **隐私扫描**：本轮 35 份新增与修改文件真实密钥、本机绝对路径、姓名与手机号 0 命中。

## 四、诚实边界与用户待办

1. 演示视频主体仍对应 `d06252a`，与当前 HEAD 的落差可用 `git rev-list --count d06252a..HEAD` 现场核对；技术说明 PDF 仍为 `fb040d9` 24 页基线快照。本轮代码与 16 条真实会话链作为独立可核证据，不冒充视频画面已更新。
2. 视频内约 155 秒 AI 协同段主要为自检报告与终端输出，不是实时输入 Prompt 的逐帧录屏。若赛事规则 2.3 严格要求现场交互录屏，请用户本人用 `Win + G` 录制一段 130–150 秒真实对话窗口（输入本次书名号或事项修复 Prompt → AI 输出补丁 → 本机测试红变绿），导出 1080p 后替换或补交，不剪接伪造。
3. 请用户核对大赛官网报名回执，确认参赛赛道为「全国高校 Vibe Coding 开发挑战赛」而非另一份规则中的「百度搭子×传智杯 AI 应用生成挑战赛」，再决定是否统一 README、技术说明与作品介绍中的赛事全称。
4. 五人试用、人工耗时对照、新独立真实样本评测仍未开展，不纳入评分证据；演示视频、赛事平台三项上传与个人信息仍为用户本人待办。
