# 第九轮筛选式升级决策与验收（2026-12-26）

输入：`知办-比赛复审报告.docx`，按「全国高校 Vibe Coding 开发挑战赛」国赛五维量规评分 **78.4 / 100**（初评 74.2，+4.2），核验基准 `848dd77`（263 次提交）。

本轮沿用同一筛选口径：逐条对照价值、与作品定位的适配度、实现成本和回归风险，明确采用、调整或舍弃；不伪造五人试用、人工耗时对照、新独立真实样本、AI 对话或视频；所有新增业务代码均由真实 `deepseek-chat` 协作产出并原样归档，助手只负责取证、写提示词、落位、验收与文档。

## 一、本机取证（先于筛选）

- 干净 Edge 无痕配置直接打开 `http://127.0.0.1:3000/welcome`，「办理路线预览」第一张事项「材料」一栏实测输出 `[object Object]、[object Object]`，第二张事项「时间」一栏输出 `12月28日 00:00`。与复审报告图 4 完全一致，属首屏 100% 必现回归。
- 根因核对：`app/lib/sampleNotices.js` 第 107 行把示例材料写成 `{name, ready}` 对象数组，`app/lib/routeEvents.js` 第 62 与 95 行原样透传给 `ev.materials`，`app/components/WelcomeScreen.js` 第 217 行直接 `ev.materials.join("、")`。同一文件第 16–23 行 `formatEventTime(ts)` 无条件拼 `hh:mm`，没有消费 `buildRouteEvents` 已提供的 `hasExplicitTime` 与 `timeNote`。
- `app/components/WelcomeScreen.js` 第 80–83 行 `handleTrySample` 只补不存在的 ID，评委若复用看过旧演示的浏览器会保留旧示例条目，仍可能看到修复前的截断文案。
- 复审报告对测试盲区的判断成立：`scripts/rehearsal-round8.mjs` 17 条断言没有访问 `/welcome`，因此漏检了共享同一份示例数据的相邻消费方。

## 二、筛选矩阵

| 评审建议 | 结论 | 价值 | 适配度 | 成本 | 风险 | 理由 |
| --- | --- | --- | --- | --- | --- | --- |
| P0-A 欢迎页材料字符串归一化与时间尊重 `hasExplicitTime` | **采用** | 高 | 高 | 低 | 低 | 直接消除评委首屏 `[object Object]` 与 `00:00` 假精确，与 04 文档自述口径一致；在 `routeEvents.js` 出口统一归一化并在 `WelcomeScreen.js` 消费端双保险，不改解析口径 |
| P0-A 补首屏浏览器断言（欢迎页预览不含 `[object Object]`、不含 `00:00`、含「具体时刻未说明」） | **采用** | 高 | 高 | 低 | 低 | 把相邻消费方纳入自动化护栏，防止第三次漏检；在既有 `rehearsal-round8.mjs` 内追加，17 → 20 条 |
| P0-A 顺手修老示例不刷新 | **采用（调整）** | 中高 | 高 | 低 | 低 | 仅对 `sample_` 前缀的内置示例按 ID 用新构造对象替换，用户自建通知与改期记录一律保留，避免复用旧浏览器时看到历史缺陷 |
| P0-B 重录演示视频，含 ≥2 分钟真实输入 Prompt 录屏 | **调整为用户本人待办** | 极高 | 高 | 高 | 高 | 纠正第八轮决策中的不准确技术表述：Windows 10/11 原生 `Win + G` 与截图工具确实可零安装录制，不存在「不能录屏」的技术障碍；真正的边界是实时输入 Prompt 与 AI 对话纠偏必须由用户本人真实操作并录屏，助手不得伪造、剪接或用静态报告冒充实时过程。给出可照做清单，不代录 |
| P1-1 核实赛道归属与官网三栏链接 | **用户本人待办** | 极高 | 高 | 极低 | 资格级 | 赛道归属决定评分量规与创作工具硬性要求，必须本人登录报名后台核对回执；三栏公开链接需无痕窗口实测 |
| P1-1 网盘压缩包补一份源码包做双保险 | **采用** | 中 | 高 | 低 | 低 | 在交付 ZIP 内另附不含 `node_modules`、`.next`、`.env.local` 的源码压缩包并做隐私扫描，与 Public 仓库双通道保证评委可离线复现 |
| P1-2 技术说明 PDF 正文同步到当前 HEAD | **调整（最小增量）** | 中 | 高 | 中 | 中 | 不重排 24 页主体版式，采用在正文前部更新版本基线与指标口径并附第 8、9 轮修复摘要的方式；导出后必须验证 ≤30 页、字体嵌入、无半空页，否则回退并继续如实标注基线 |
| P2 受控优化材料漏抽 3 件与重写核心解析正则 | **舍弃（赛后）** | 中 | 中 | 高 | 高 | 48 条全对 24/48（独立组 7/24）仍是 2c 上限，但截止前夜改动 `parseNoticeText` 系列正则易引入新回归，且不得伪造新独立样本评测；赛后再做 |
| P2 继续拆分 `app/page.js` 1552 行与精简黄横幅、重复标题 | **舍弃** | 低至中 | 中 | 高 | 中 | 组件接线与 DOM 结构变动会牵动既有七组浏览器断言，本轮收益低于回归风险；保持第八轮的明确取舍 |

## 三、关键改动与真实 AI 协作链

| 链 | 提示词与会话 | 往返 | 真实红→绿与纠偏 |
| --- | --- | --- | --- |
| Q（145） | `prompts/145-welcome-preview-consistency.md`、`145-facts.md`、`prompts/raw-chains/145-welcome-preview-consistency.json` | 1 | 由同学第一人称口吻描述首屏对象字面量与零点时刻现象，AI 在 `routeEvents.js` 出口归一化材料并在 `WelcomeScreen.js` 消费端双保险，`formatEventTime` 尊重 `hasExplicitTime` 与 `timeNote`，`handleTrySample` 仅刷新 `sample_` 内置示例；会话原文与 `.ai-out-145.md` 原样归档，不补造对话 |

落位代码：`app/lib/routeEvents.js`、`app/components/WelcomeScreen.js`、`scripts/rehearsal-round8.mjs`、`README.md`、`prompts/raw-chains/README.md`、`docs/ai-iteration-chains.md`、`docs/journal/2026-12-26.md`、`docs/upgrade-decision-2026-12-26-round9.md`。

## 四、验收结果（全部现场实跑，不许以自述代替）

1. 干净首次访问 `/welcome`，「办理路线预览」不含 `[object Object]`、不含 `00:00`，显示「《国家助学金申请表》」「家庭经济困难证明复印件」与「具体时刻未说明」。
2. 既有示例幂等路径：预置旧 `sample_1` 与用户自建通知再点「体验示例」，旧条目被新示例替换，用户自建通知完整保留。
3. `npm run verify:offline` 47/47、`npm run test:round8-browser` **21/21**（原 17 条 + 首屏 3 条 + 老示例幂等 1 条）、`npm run check:prompt` 185 份违规 0、`npm run check:regex` 40 文件干净、`npm run build` exit 0；七组既有浏览器彩排零回退（onboarding 14/0、confirm-risk 11/0、correction-ui 19/0、negative-material 32/0、p1p2 19/0、d7 0.000、upgrade 系列全过）。
4. **金丝雀精确报红**：先在 `WelcomeScreen.js` 注入旧时间与旧材料拼接实现，新增两条断言报红 19/21；再在 `routeEvents.js` 注入旧透传实现，三条首屏断言全部报红 18/21；从备份恢复并重建后复跑 21/21。备份在任何注入前单独完成，断言一字未放宽。
5. 新增和修改的 8 份文件真实密钥、本机绝对路径、姓名与手机号隐私扫描 0 命中。
6. 交付包内五份材料与源码包哈希核对一致，源码包不含密钥与依赖目录。

## 五、诚实边界与用户待办

1. 真实 AI 协同 ≥2 分钟录屏与演示视频更新仍由用户本人完成，依据 `05_知办-README复现.docx` 的重录清单执行，导出 1080p MP4 后上传公开视频平台并回填官网表单、README 与 05 文档；助手不代录、不剪接、不伪造。
2. 赛道全称与三栏公开链接仍需用户核对报名回执与无痕窗口实测后再定。
3. 五人试用、人工耗时对照、新独立真实样本评测按此前决定不做，不得补造。
