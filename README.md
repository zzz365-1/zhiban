# 知办 zhiban — 校园事务行动中枢

把一条校园通知，变成一条能核对、能跟踪、能同步的办理路线。

粘贴通知原文，系统拆出要办的事项、时间、地点和要带的材料，
排成一条可核对的办理路线，同步到日历，并在补充通知到达时对比新旧安排。
所有数据只存在本机浏览器，不上传服务器，不需要注册登录。
面向第九届传智杯 AI 创新应用挑战赛国赛，作品定位为「校园事务行动中枢」，对应官方推荐方向 6「校园/垂直社区全栈 MVP 平台」。

> **主链边界**：知办只辅助整理、原文核对与本机留痕，可能漏判误判，不鉴定通知真伪，
> 不替用户做重要性判断，不自动发送、报名、缴费、提交或对外办理。
> 「已办理」只是本机记录，不代表学校或外部平台已受理，实际结果以官方原渠道为准。
> 七条真实迭代过程的一页总图见 [`docs/process-chain-national.svg`](docs/process-chain-national.svg)。

**本项目是第九届传智杯 AI 创新应用挑战赛参赛作品。项目中的产品代码由 DeepSeek 按归档提示词生成，
学生负责需求拆解、提示词编写、本机验收与返修，完整过程见第七节。**

> **版本说明**：`cffa508` 是省赛代码冻结点，国赛在此基线上继续迭代，不再把该提交当作当前版本。
> 国赛阶段已完成品牌与日期可测性修复 `3ae5067`、量化指标前置 `5986595`、
> 办结证据与示例修复 `376aedf`、主链边界与七链图 `5d42171`、详情办结路径修复 `25de8b9`。
> D6 真实样本技术回归与校园口语修复已完成，提交 `83f4646`，脱敏结果见
> [`docs/self-check-2026-12-16-d6.md`](docs/self-check-2026-12-16-d6.md)。
> D7 无密钥生产彩排已跑通导入、核对、办理、改期、归档五阶段，最终失败率 0%，见
> [`docs/self-check-2026-12-16-d7.md`](docs/self-check-2026-12-16-d7.md)；报名状态不由系统代为确认。
> 解析正确率专项已完成，30 条开发样本五字段 141/160、全字段含材料 21/30，验收见
> [`docs/self-check-2026-12-16-accuracy.md`](docs/self-check-2026-12-16-accuracy.md)。
> 事项五类字段现可人工纠正并留下前后值、时间和原文依据，首屏指标默认折叠，并为演示提供固定虚构案例，
> 验收见 [`docs/self-check-2026-12-21-correction.md`](docs/self-check-2026-12-21-correction.md)。
> 五人试用、人工耗时对照和新独立真实样本评测本轮决定不执行，仅保留采集模板，
> 不作为评分证据，也不写成已完成。
> 标记完成现需先经过办理前确认，解析结果会提示高风险说法，验收见
> [`docs/self-check-2026-12-21-confirm-risk.md`](docs/self-check-2026-12-21-confirm-risk.md)。
> 欢迎页已重构为企业级简洁首屏，并提供五步可跳过演示教程，验收见
> [`docs/self-check-2026-12-21-onboarding.md`](docs/self-check-2026-12-21-onboarding.md)。
> 当前改动请以 `git log --oneline` 和最新提交号为准。
> 省赛运行截图是 `docs/screens/2026-11-05-146` 到 `163`，国赛新增截图从 `166` 起编号。
> 技术说明 PDF 仓库内直链见 [`deliverables/02_知办-技术说明.pdf`](deliverables/02_知办-技术说明.pdf)，
> 为 24 页 A4，正文主体对应 `fb040d9` 基线，末页附第八、九轮版本增补说明，后续口径见
> [`docs/upgrade-decision-2026-12-26-round8.md`](docs/upgrade-decision-2026-12-26-round8.md) 与
> [`docs/upgrade-decision-2026-12-26-round9.md`](docs/upgrade-decision-2026-12-26-round9.md)；
> 各提交对应的视频与文档基线可用 `git rev-list --count d06252a..HEAD` 现场核对
> （视频基线为 `b78bb58`，其后 `app/` 零差异，`scripts/` 仅新增链 R 现场生成的独立模块
> `scripts/live-material-normalizer.mjs`，可用 `git diff b78bb58..HEAD -- app scripts` 核对）。
> 演示视频已按代码基线 `b78bb58` 与重录脚本四段结构全新制作，7 分 25 秒、1920×1080、25fps、
> 画面铺满无周边留白，AI 协同连续实录段 197 秒（3 分 17 秒）；A/C/D 段为真实浏览器与终端操作，
> B 段为参赛学生本人在 DeepSeek 页面逐字手输 Prompt 与模型实时输出的连续屏幕录像
> （原速、未加速、未内部剪辑、未补录；原声保留，中文烧录字幕与后期机器合成语音如实标注讲解），
> 仓库第 146 号链为同一材料归一化需求的规范化改写与两轮本机复测归档（生成
> `scripts/live-material-normalizer.mjs`，两轮 8/8 断言通过），与视频真人手输实录并列展示、不混作同一场对话，
> 制作口径见 [`docs/demo-video-b78bb58-notes.md`](docs/demo-video-b78bb58-notes.md)。
> 本地演示已配置 `.env.local` 时，修改密钥后必须重启 `npm run start` 才会加载，
> 否则 `/api/parse` 返回 `no_key` 并走本地规则降级，不影响离线校验与页面主链。

---

## 作品速览

**解决的校园实际问题。** 校园通知常把好几件事写在同一段话里，时间写法五花八门
（「下午5点」「下周三」「11月5日前」），要带的材料散落在长句中，发完还可能再来一条
补充通知改时间改地点。同学真正需要的不是一份摘要，而是「我要做什么、什么时候、
去哪、带什么、凭哪句话」，以及改期之后旧安排会不会跟着变、办过的事会不会被冲掉。
知办把这件事收窄成一个面向行动项的窄任务，不做通用文档理解。

**已实现功能。** 粘贴或多条批量导入通知，自动拆出办理事项并标注时间类型（办理截止／活动开始）、
日期时间、地点、材料清单与原文依据；材料逐项可勾、事项可标记完成与撤销；
工作台按待确认、即将截止、待办理分组；大日历按事项摊平展示；
文字汇总可一键复制；时间冲突、截止事项集中、缺结束时间三类提醒；
欢迎页提供五步可跳过演示教程；标记完成前须经过三项确认，高风险说法会提示重点核对，但不改抽取结果；
补充通知须用户手选原通知、对比新旧安排并确认后才更新，保留修改历史；
重复导入分完全相同、疑似重复、标题相同内容不同、全新四档，可查看已有、跳过或明确另存。

**两个主要亮点。**

1. **可核对的办理路线**：每个事项的名称、时间、地点、材料都带一条原文依据，
   点结果字段会选中原文对应那句话；展示值与原文写法不一致时（例如展示 17:00、
   原文写「下午5点」）由出处核对做归一化反查。「通知要求」与「系统建议」分区展示，
   原文没写具体时刻就注明「具体时刻未说明」，不擅自补 17:00 或 23:59。
2. **补充通知对比与安排同步**：改期通知不自动覆盖，先列出变化前、变化后与依据原句，
   确认后只改被提及的字段，未提及的要求保留，已完成事项不回退，
   日历只留新安排一次，每次更新写一条可回看的变更记录。

---

## 一、10 分钟极速复现指南

面向第一次拿到本仓库的人。按顺序做即可，不需要理解实现细节。

### 前置条件

| 项目 | 要求 | 说明 |
| --- | --- | --- |
| Node.js | 20.9 或更高，本项目在 v22.22.2 上开发验证 | 官网 https://nodejs.org 下载 LTS 版 |
| npm | 随 Node.js 一起安装 | 用于安装依赖 |
| Git | 任意近年版本 | 用于克隆仓库 |
| 网络 | 仅首次 `npm install` 需要 | 安装完成后的自检与核心体验全部离线 |

### 步骤

```bash
# 1 克隆仓库
git clone https://github.com/zzz365-1/zhiban.git
cd zhiban

# 2 安装依赖，约 3 到 5 分钟
npm install

# 3 配置模型密钥，这一步可以整步跳过，见下一节
cp .env.example .env.local
# Windows CMD 用 copy .env.example .env.local，PowerShell 用 Copy-Item
# 用任意编辑器打开 .env.local，把等号后面换成你自己的 DeepSeek Key

# 4 一键顺序跑完所有离线校验（无需密钥、无需联网）
npm run verify:offline

# 5 启动
npm run dev
```

浏览器打开 **http://localhost:3000**。首次访问会先看到欢迎页，点「进入工作台」即可。

### 没有密钥也能完整体验

**如果你没有 DeepSeek 的 Key，请直接跳过第 3 步，应用照常启动，核心流程全部可用。**

这是刻意设计的降级路径：模型不可用时自动回退到本地规则引擎。
解析结果页顶部显示「本地规则识别」或具体的降级原因短标签，
保存后的通知详情来源标签显示「本地识别」，而不是「模型补充」。
填了通知发布日期之后的相对日期换算、事项拆分、办理路线、
材料勾选、日历、整理成文字、补充通知对比、冲突提醒全部照常工作，只有开放式语义抽取会弱一些。
日历文件导出已改为命令行方式（`npm run export:ics` 需带参数），界面上不再提供下载按钮。
2026-11-05 在独立干净目录、完全不配 `.env.local` 的条件下按本节步骤实跑过一遍，
接口 `/api/parse` 返回 `no_key`，浏览器里仍然完成了「新增通知 → 解析 → 保存 → 工作台」整条路线。

这个「弱一些」我们量过，分母是人工逐条判断有值的那些条，不是全部素材。
100 条真实校园通知里，人工判断有截止日期的是 91 条、有地点的是 70 条，
剩下 9 条没写日期、30 条压根没写地点，这类通知程序给空本来就是对的。

| 口径 | 截止日期 | 地点 |
| --- | --- | --- |
| 降级路径，本地规则 | 85 / 91，约 93% | 68 / 70，约 97% |
| 接模型路径 | 88 / 91，约 97% | 68 / 70，约 97% |

一条命令就能复现这两个数字，全程不联网、不要密钥：

```bash
npm run coverage
```

它现场跑降级路径，接模型路径读 `scripts/batch-run-031.mjs` 已经产出的报告，
不重复调用模型，跑完会把哪几条没抽到、人工判的是什么一起列出来。

**换句话说：评委不需要我们的密钥，也不需要联网，就能把应用跑起来并走完整条流程。**
需要如实说明的是，走本地规则路径时字段覆盖率低于接模型的水平，
第六轮 48 条评测语料的逐条结果见 `docs/eval-report.md`。

如果配置了密钥但调用失败，超时、网络异常、返回格式非法各有独立文案，
界面会明确显示具体原因并保留用户输入的原文，不会静默假装成功。

---

## 二、5 分钟走一遍核心功能

1. 首次进入是欢迎页，点「进入工作台」；也可以点「体验示例」直接载入标注为「示例」的演示数据。
2. 工作台上点「新增通知」，粘贴一条通知原文，点「开始解析」。
3. 右侧结果区给出办理路线，一条通知可以拆成多个事项，每个事项有名称、时间类型、日期时间、地点、材料清单和状态。
4. 点结果里的字段，上方原文区会自动选中对应那句话，用来核对依据。原文在上、解析结果在下，是上下分区，内容多时各自滚动。
5. 材料可以逐项勾选，事项可以标记完成和撤销，刷新页面后仍然保留。
6. 点「保存到我的通知」，之后在「我的通知」「日历」「变更记录」里都能看到它。
7. 收到补充通知时，再点「新增通知」粘贴，系统会让你手选要修改的原通知，
   显示变化前后与原文依据，确认后才更新，并同步刷新办理路线、日历和提醒。

一条可以直接粘贴的示例：

```
关于2026年国家助学金评审工作安排的通知
各班请于11月5日下午5点前将纸质申请表报送至学生工作处A302办公室。
评审会定于11月8日晚7点在行政楼A302会议室召开，请各班班长届时到场。
```

会拆成「提交纸质申请表」和「参加评审会」两个事项，
前者是办理截止 11 月 5 日 17:00，后者是活动开始 11 月 8 日 19:00，
各自带自己的地点，不会串。「下午5点」和「晚7点」都能在原文里定位到。

**演示数据说明**：欢迎页的「体验示例」和工作台右上角的「示例通知」插入的是
`app/lib/sampleNotices.js` 生成的**示例数据**，界面上有「示例」来源标签和「示例数据」紫色角标，
只往前插不清空你自己保存的通知。工作台右上角的「载入演示案例」不同，它只把一条固定的虚构说明会
原文和发布日期填入新增通知弹窗，仍走真实解析，不直接注入解析结果。不配密钥时走的是**本地解析模式**，
来源标签显示「本地识别」。
演示素材自检命令是 `npm run demo:check`，`docs/demo-notices.md` 里有 10 条示例原文，
`docs/demo-script.md` 里有 13 步演示流程。

**示例数据怎么载入、怎么用。** 两个入口：首次进欢迎页点「体验示例」，
或在工作台点右上角「示例通知」。两者都只往列表前面插入、不清空已有数据，
插入的条目带「示例」来源标签和「示例数据」角标，可在筛选里单独看或跳过。
想用自己准备的通知，直接点「新增通知」把 `docs/demo-notices.md` 里任一整段原文
粘进文本框再点「开始解析」即可；不需要先载入示例。
`docs/demo-outline-2026-11-05.md` 给出一条 7 步正式演示路线。

---

## 三、自检命令

本项目把「验证」当作一等公民。除 `check:key` 用于验证本机密钥配置、会发起一次模型请求外，
以下命令**全部离线运行，不依赖网络，不需要密钥**。

```bash
# 配置与规范
npm run check:key          # 检查密钥配置状态，不打印密钥内容
npm run check:prompt       # 检查归档提示词的书写规范
npm run check:regex        # 检查代码里是否有过度转义的正则
npm run test:regex-lint    # 正则写法的回归

# 抽取与融合
npm run test:extract       # 规则引擎抽取
npm run test:location      # 地点抽取
npm run test:relative      # 相对日期本地换算
npm run test:classify      # 分类值域校验
npm run test:grounding     # 反幻觉出处核对
npm run test:locate        # 原文定位
npm run test:materials-date # 材料与日期边界
npm run test:audience-materials # 面向对象与材料
npm run test:title         # 标题生成
npm run test:mode-guard    # 模式切换保护
npm run test:manual        # 手动编辑
npm run test:share         # 文字汇总
npm run test:completion    # 办结时间、原文依据、撤销与核对清单，13 条
npm run test:completion-confirm # 办理前确认清单与三项确认条件，12 条
npm run test:risk-hints    # 高风险说法识别、负例与去重，10 条
npm run test:demo-guide    # 五步演示教程内容、索引与坏实现，10 条
npm run test:correction    # 五类事项字段人工纠正、历史留痕与同步，30 条
npm run test:detail-status # 本地降级结果与详情状态，12 条
npm run test:real-data-eval # 真实样本统计器虚构测试，8 条
npm run test:colloquial    # 校园口语零事项修复与纯告知负例，26 条
npm run test:accuracy      # 材料、多事项、明确日期与地点专项，54 条
npm run test:batch         # 批量粘贴

# 事项、路线、补充通知、提醒
npm run test:items         # 事项拆分
npm run test:route         # 办理路线与日历同源
npm run test:patch         # 补充通知变更对比，26 条
npm run test:conflict      # 日程冲突与截止集中，29 条
npm run test:calendar      # 日历视图
npm run test:sample        # 示例通知

# 分轮回归（每轮改动都留一条可复跑的断言链）
npm run test:round1        # 中文数字时间、零事项兜底、材料边界
npm run test:round2        # 材料限定词与并列项、办理路线排序与日历同源
npm run test:round3        # 补充通知的识别、匹配、前后对比、落盘与负例
npm run test:round4        # 整轮实测里修掉的五个抽取缺陷
npm run test:round5        # 通知发布日期入口与相对日期换算
npm run test:round6        # 字段定位与多通知链路，53 条
npm run test:round7        # 日期时间、动作命名、时间类型、疑似重复、工作台，132 条
npm run test:negative-material # 否定语境材料与事项误抽、真材料不回退与金丝雀，18 条

# 交付复核
npm run coverage           # 两条路径的字段覆盖率实测
npm run eval               # 48 条评测语料逐条比对，生成 docs/eval-report.md
npm run validate:ics       # 日历文件导出校验
npm run demo:check         # 演示素材自检
```

`package.json` 共 56 个 npm 脚本。上面这一节列出的 **47 条是校验命令**，
全部离线运行（零网络、零密钥），由 `npm run verify:offline` 动态枚举并逐条实跑；
其余 9 条是 `dev` / `build` / `start` / `check:key` / `export:ics` / `ui:shot` /
`test:p1p2-browser` / `test:round8-browser`（后两条需要本机生产服务）与 `verify:offline` 自身。
`check:key` 单独一条用于验证密钥配置，会发起一次模型请求。
校验脚本每条都直接 import 生产模块，不存在另写一份「相似实现」的情况。
相对日期、反幻觉与分轮回归里包含故意写错的金丝雀用例，
用于证明「如果实现坏了，测试真的会报红」，而不是永远显示通过。
2026-12-16 D7 最终现场逐条实跑：当时 37 条离线命令全部 `exit 0`，
`npm run test:round7` 132 条断言通过、2 条金丝雀按预期报差异，
办结测试 13 条、详情状态测试 12 条、真实样本统计器虚构测试 8 条、校园口语测试 26 条均通过。
D7 无密钥生产浏览器彩排 20 条断言全过，五阶段失败率 0%，复现脚本为 `scripts/rehearsal-d7.mjs`。
解析正确率专项新增 54 条断言，48 条评测语料全字段正确 23 条，其中独立评测组仍为 6 / 24。
30 条真实开发样本五字段正确 141 / 160，全字段含材料正确 21 / 30。
2026-12-21 人工纠正专项新增 30 条纯函数断言和 19 条真实浏览器断言。
办理前确认与高风险提示新增 22 条纯函数断言和 11 条真实浏览器断言。
五阶段主链断言增加到 21 条并全部通过。欢迎页与教程新增 10 条纯函数断言和 14 条真实浏览器断言，
浏览器断言合计 65 条全过。最终 42 条离线命令、生产构建、
375、768、1280、1920 四种宽度与键盘 Escape 验收全部通过。
2026-12-26 第三轮升级后现场复跑：`npm run verify:offline` 44/44、
`npm run test:negative-material` 18/18 含两条金丝雀、五组既有浏览器彩排 75 条加新增 12 条共 87 条断言 0 失败、
`npm run build` exit 0；决策与核验记录见 `docs/upgrade-decision-2026-12-26-round3.md`。
第四轮升级后现场复跑：`npm run verify:offline` 仍 44/44（未新增 npm 脚本）、
`npm run test:negative-material` 28/28 含三条金丝雀、六组浏览器彩排合计 98 条断言 0 失败、
`npm run build` exit 0；决策与核验记录见 `docs/upgrade-decision-2026-12-26-round4.md`。
第五轮升级后现场复跑：`npm run verify:offline` 46/46、
`npm run test:material-invariant` 12/12 含两条金丝雀、`npm run test:coverage-crlf` 10/10 含坏实现注入报红、
`npm run test:negative-material` 28/28、六组浏览器彩排合计 104 条断言 0 失败、
`npm run build` exit 0；决策与核验记录见 `docs/upgrade-decision-2026-12-26-round5.md`。
第六轮升级后现场复跑：`npm run test:material-invariant` 17/17 含三条金丝雀、
`npm run test:coverage-crlf` 单独复跑 10/10 含坏实现注入报红、`npm run test:negative-material` 28/28、
六组浏览器彩排合计 107 条断言 0 失败、`npm run build` exit 0；
完整套件内 `test:coverage-crlf` 受本机安全删除守卫临时目录清理干扰，详见 `docs/upgrade-decision-2026-12-26-round6.md`。
第七轮按复审报告的 P1 与 P2 完成窄屏布局、阶段式进度反馈、本机数据备份和核心模块保真拆分，现场连续两次复跑 `npm run verify:offline` 均为 `pass=47/47 fail=0`（此前一次完整套件内 `test:coverage-crlf` 曾受本机安全删除守卫偶发清理临时目录干扰报 46/47，单独复跑 `npm run test:coverage-crlf` 10/10，非代码缺陷），`npm run test:local-backup` 34/34 含两条金丝雀，七组真实浏览器彩排合计 126 条断言 0 失败，`npm run build` exit 0；决策与核验记录见 `docs/upgrade-decision-2026-12-26-round7.md`。
第八轮按比赛评审报告修复门面示例与倒计时硬伤、同步页面指标口径并补站点图标，现场 `npm run verify:offline` `pass=47/47 fail=0`、`npm run test:material-invariant` 21/21 含四条金丝雀、`npm run test:sample` 23/23 含两条金丝雀、新增 `scripts/rehearsal-round8.mjs` 17/17 且七组既有彩排零回退、`npm run build` exit 0；3000 端口已加载 `.env.local` 密钥，`/api/parse` 实测 `ok:true`。决策、录屏与赛事核实待办见 `docs/upgrade-decision-2026-12-26-round8.md`。

第六轮的整体验收记录在 `docs/acceptance-2026-11-03.md`，
48 条评测语料在 `docs/eval-cases.json`，逐条预期、实际与错误原因在 `docs/eval-report.md`。

---

## 四、目录结构

```
zhiban/
├── app/                          # Next.js App Router 应用主体
│   ├── api/parse/route.js        # 服务端模型调用出口，读 .env.local，不接触业务数据
│   ├── components/               # 界面组件
│   │   └── ui/                   # 通用组件库与线性图标库，内联 SVG，无第三方图标依赖
│   ├── lib/                      # 核心逻辑，纯函数，可单独在命令行里跑
│   │   ├── extractNotice.js      # 规则抽取，含时间区间与结束时间
│   │   ├── relativeDate.js       # 相对日期本地换算，确定性代码
│   │   ├── aiExtract.js          # 模型调用与结果融合
│   │   ├── grounding.js          # 反幻觉出处核对
│   │   ├── noticeItems.js        # 把一条通知拆成多个事项
│   │   ├── routeEvents.js        # 摊平成日历与待办事件
│   │   ├── noticePatch.js        # 补充通知变更抽取与应用
│   │   ├── conflict.js           # 日程冲突与截止集中提醒
│   │   ├── calendar.js           # 月历构造
│   │   └── parseOne.js           # 单条通知编排入口
│   ├── welcome/page.js           # 欢迎页路由
│   ├── page.js                   # 主页面，左侧导航加四个视图
│   ├── layout.js                 # 根布局
│   └── globals.css               # 视觉规范，主题色、通用类名、动效与减弱动态效果兜底
├── scripts/                      # 离线自检、评测与真实浏览器验收脚本
├── prompts/                      # 提示词归档，180 份，编号到 140，含十二条完整迭代链
├── docs/                         # 技术文档、评测语料、开发日志、运行截图
│   ├── journal/                  # 每日开发日志，过程可复现的原始记录
│   ├── screens/                  # 实际运行截图
│   ├── eval-cases.json           # 48 条评测语料，区分开发调试与独立评测
│   ├── eval-report.md            # 逐条预期、实际结果与统计
│   ├── real-data-regression-2026-12-16.md # 30 条真实群通知脱敏回归
│   ├── acceptance-2026-11-03.md  # 第六轮整体验收
│   ├── demo-notices.md           # 10 条演示通知
│   └── demo-script.md            # 13 步演示流程
├── deliverables/                 # 录屏与截图等交付物
├── .env.example                  # 环境变量模板，只有占位符，没有真实密钥
├── .gitignore                    # 忽略 .env.local 与本地临时文件
├── package.json
└── README.md
```

---

## 五、技术栈与依赖

| 类别 | 版本 | 用途 |
| --- | --- | --- |
| Node.js | 20.9 及以上，实测 v22.22.2 | 运行时 |
| Next.js | 16.3.8，App Router | 前端框架与服务端模型出口 |
| React | 19 | 界面 |
| react-dom | 19 | 渲染 |
| Tailwind CSS | 4.1.0 | 样式，配合 `@tailwindcss/postcss` 4.1.0 与 `postcss` 8.5.0 |
| DeepSeek | 生产用 `deepseek-flash`，代码生成对话用 `deepseek-chat` | 开放式语义抽取 |

零数据库、零外部服务依赖。通知数据存在浏览器 `localStorage` 的 `zhiban.notices.v1`，
另有 `zhiban.welcomed` 记录是否看过欢迎页；刷新后保留，同一浏览器多个标签共享。
**实际使用限制**：换浏览器、换设备、清理站点数据、使用无痕窗口都会丢失，
没有账号体系、没有云同步、没有服务端备份，也不支持多人协作。
解析时通知原文只在本机内存中处理；只有配置了模型密钥时，
服务端 `/api/parse` 才会把原文发给模型接口做语义抽取，密钥不落盘、不进日志。
这是刻意选择：不收集任何个人信息，代价是数据不做跨设备持久化。

### 环境变量

只需一个变量，模板在 `.env.example`：

```
DEEPSEEK_API_KEY=sk-在这里粘贴你自己的key
```

复制成 `.env.local` 后填入自己的 Key。`.env.local` 已被 `.gitignore` 忽略，
**真实密钥不进代码、不进文档、不进仓库**。不配置也能用，见第一节。
模板文件 `.env.example` 只有占位符，没有任何真实密钥。

| 变量名 | 必填 | 说明 |
| --- | --- | --- |
| `DEEPSEEK_API_KEY` | 否 | 只在服务端 `app/api/parse/route.js` 读取，浏览器端拿不到 |

模型配置方式是固定的：服务端向 `https://api.deepseek.com/chat/completions`
发送单轮请求，模型名 `deepseek-flash`，`stream: false`，20 秒超时；
提示词由 `app/lib/parsePrompt.js` 构造，返回结果与本地规则结果由
`parseOne.js` / `aiExtract.js` 融合，并经过 `grounding.js` 回原文核对。
代码生成对话使用 `deepseek-chat`，那是开发期工具，与运行时模型不是同一处调用。
未配置、超时、网络异常、返回为空、格式非法各有独立错误码与界面文案，
不会静默假装成功。配置后可用 `npm run check:key` 验证（该命令会发起一次模型请求），
其余校验命令一律不读密钥。

---

## 六、核心设计思路

一句话概括：**用最小的模型能力解决最大的语义难题，其余全部交给确定性代码。**

模型擅长理解自然语言，不擅长算术，也不保证不编造。所以本项目做了三件事。

**1 相对日期交给本地代码算。**「下周三」「三天后」这类说法，早期交给模型换算，
实测约 1/20 概率算错，把 temperature 设为 0 也消除不了。现改为本地纯函数
`relativeDate.js` 换算，提示词要求模型原样返回相对说法、不要自己算。

**2 模型输出必须回原文溯源。**`grounding.js` 把模型返回的日期、时间、地点、材料、
面向对象回原文找依据，找不到即置空并记录原因。提示词里写「不许编造」只是要求，
代码里回查才算约束。

**3 只有确定的信息才做确定的判断。**第五轮的冲突提醒只在两项活动都有明确开始和
结束时间时才计算重叠，一项结束等于另一项开始不算撞车，只有开始时间时只提示
「结束时间待补充」，绝不假设活动一般开多久。同一天多个截止叫「截止事项集中」，
不叫冲突。

**4 不自动改官方通知。**补充通知必须用户手选原通知、看过变化前后对比、点确认才落盘，
未提及的字段保留，歧义先确认不覆盖，每次更新都留修改历史。

---

## 七、真实开发过程在哪里

本赛事重视过程可复现性，证据全部留在仓库里，没有事后补造。

![四条省赛证据链与三条国赛新增链](docs/process-chain-national.svg)

| 想看什么 | 去哪里看 |
| --- | --- |
| 每一轮改了什么、为什么改、哪次翻车 | `docs/journal/` 每日日志 |
| AI 协同的完整提示词与返修往返 | `prompts/` 共 185 份归档，编号 001 到 145 |
| 十七条可直接核验的完整逐字多轮会话原文 | `prompts/raw-chains/`（17 份原样会话 + 55 份单轮回复 + 18 份本机回传追问 + 索引） |
| 四条省赛证据链与十六条国赛新增链 | `docs/ai-iteration-chains.md` |
| 七条真实迭代过程的一页总图（截至链 G） | `docs/process-chain-national.svg` 与同名 PNG，链 H 见上两行原始归档 |
| 提交演进链路 | `git log --oneline`，逐次提交可核对 |
| 功能清单（面向评审速览） | `docs/feature-list.md` |
| 2026-11-04 标题定位与全链路核查 | `docs/self-check-2026-11-04-round6.md` |
| 最后一轮开发前验收案例 | `docs/acceptance-cases-round7.md` |
| 最后一轮自检与实际检查结果 | `docs/self-check-2026-11-05-round7.md` |
| D7 无密钥五阶段彩排与失败修复 | `docs/self-check-2026-12-16-d7.md` |
| 解析正确率专项与真实样本对照 | `docs/self-check-2026-12-16-accuracy.md` |
| 人工纠正、首屏聚焦与窄屏键盘验收 | `docs/self-check-2026-12-21-correction.md` |
| 办理前确认与高风险提示验收 | `docs/self-check-2026-12-21-confirm-risk.md` |
| 欢迎页与上手教程设计诊断 | `docs/welcome-onboarding-design-review.md` |
| 欢迎页与演示教程验收 | `docs/self-check-2026-12-21-onboarding.md` |
| 五人真实试用采集包 | `docs/trial-five-person-protocol.md` |
| 人工耗时对照采集表 | `docs/manual-time-comparison-template.md` |
| 新独立真实样本提交模板 | `docs/independent-real-sample-submission-template.md` |
| 国赛新版 7 分 30 秒拍摄稿 | `docs/demo-video-script-national.md` |
| 国赛视频真实录屏与隐私清单 | `docs/video-record-checklist-national.md` |
| 演示提纲（收到通知到日历同步） | `docs/demo-outline-2026-11-05.md` |
| 演示视频录制模板 | `docs/video-record-template-2026-11-04.md` |
| 阶段性结论与排期 | `docs/plan-2026-11-01.md` |
| 覆盖率口径与实测 | `npm run coverage`，`docs/batch-report-031.md` |
| 48 条评测语料与逐条结果 | `docs/eval-cases.json`、`docs/eval-report.md` |
| 整体验收 | `docs/acceptance-2026-11-03.md` |
| 实际运行截图 | `docs/screens/` |

### Prompt—提交—逐字会话证据导航

评审只需三分钟即可定位三条以上完整核心功能迭代链。下表列出十七条原始会话的入口与索引，逐轮提问、AI 原话与本机回传的错误输出均在 `prompts/raw-chains/` 原样保存，对应提交号与纠偏经过见 `prompts/raw-chains/README.md` 和 `docs/ai-iteration-chains.md`，可用 `git log --format='%h %ai %s'` 现场核对先后关系。

| 链 | 逐字会话 JSON | 提示词归档 | 核心功能与真实纠偏 |
| --- | --- | --- | --- |
| A | `prompts/raw-chains/051.json` | `prompts/051-design-system-and-welcome.md` | 视觉规范底座与欢迎页，输出截断后只补剩余部分 |
| B | `prompts/raw-chains/058.json` | `prompts/058-conflict-module.md` | 冲突提醒模块，正则字符类约束纠偏 |
| C | `prompts/raw-chains/062.json` | `prompts/062-pending-false-positive.md` | 待定说法误判修复，不改测试期望靠语义改实现 |
| D | `prompts/raw-chains/052b.json` | `prompts/052b-workspace-overview-and-dialog.md` | 工作台与新增弹窗，拒绝占位组件 |
| E | `prompts/raw-chains/133-negative-material.json` | `prompts/133-negative-material-context.md` | 否定语境材料误抽，六往返含两次红→绿 |
| F | `prompts/raw-chains/134-negative-generalization.json` | `prompts/134-negative-generalization.md` | 独立对抗反例泛化修补，五往返 |
| G | `prompts/raw-chains/135-material-invariant.json` | `prompts/135-material-invariant-and-crlf.md` | 事项层材料不变量与 CRLF 覆盖率一致，四往返 |
| H | `prompts/raw-chains/136-event-carry-material.json` | `prompts/136-event-carry-material.md` | 活动事项显式携带物分配，七往返含六次红→绿 |
| I | `prompts/raw-chains/137-narrow-screen-layout.json` | `prompts/137-narrow-screen-layout.md` | 375px 窄屏布局，浏览器实测后按行网格纠偏 |
| J | `prompts/raw-chains/138-parse-stage-feedback.json` | `prompts/138-parse-stage-feedback.md` | 解析三阶段进度反馈，静态断言红→绿 |
| K | `prompts/raw-chains/139-local-backup.json` | `prompts/139-local-backup.md` | 纯本机备份与恢复，输出截断与旧提示残留纠偏 |
| L | `prompts/raw-chains/140-module-split-boundary.json` | `prompts/140-module-split-boundary.md` | 核心模块保真拆分边界与迁移表 |
| M | `prompts/raw-chains/141-notice-items-single-source.json` | `prompts/141-notice-items-single-source.md` | 详情页事项回退与示例同源，三往返一次红→绿 |
| N | `prompts/raw-chains/142-book-title-material.json` | `prompts/142-book-title-material.md` | 成对书名号材料完整保留，两往返一次红→绿 |
| O | `prompts/raw-chains/143-countdown-location-consistency.json` | `prompts/143-countdown-location-consistency.md` | 倒计时跨年与自然日差、空地点口径统一 |
| P | `prompts/raw-chains/144-metrics-and-icon.json` | `prompts/144-metrics-and-icon.md` | 页面验证数字分集合口径与站点图标 |
| Q | `prompts/raw-chains/145-welcome-preview-consistency.json` | `prompts/145-welcome-preview-consistency.md` | 欢迎页预览材料与时间口径、老示例幂等刷新 |

原始会话 JSON 只存 `role` 与 `content`，不含模型名、时间戳或 token 用量，不能仅凭 JSON 独立证明调用的具体模型；模型口径以 `scripts/ai-patch.mjs` 与技术文档如实说明为准。

### 开发工具链与运行时模型是两件事

这里特意分开说明，避免把「谁帮我们写代码」和「应用运行时调谁」混为一谈。

**开发期，把代码写出来。** 学生始终是决策方：定义问题与痛点、划定架构边界、
编写每一条提示词、给出验收口径、判断模型产出能不能要、发现缺陷后拍板返修。
DeepSeek 作为 AI 助手协同做架构梳理、提示词打磨、代码片段落位、
本机实跑验收、回归与文档整理。具体产品代码由 DeepSeek 对话按归档提示词产出，
早期手工粘贴，后期由 `scripts/ai-patch.mjs` 读取归档提示词调用对话式模型，
回复先落到待审文件，逐片段核对唯一命中后才落位生产代码。
全过程没有事后补造对话，提示词全文在 `prompts/`，返修往返与真实提交可逐条回溯。

**运行期，应用跑起来之后。** 应用自己通过 `app/api/parse/route.js` 调用
`deepseek-flash` 做开放式语义抽取，密钥由使用者写进自己的 `.env.local`。
这是产品的一个可选增强功能，与开发时用的工具完全无关。
模型不可用就回退本地规则，所以评委不配密钥、不联网也能走完整条流程。
除开放式语义抽取外，相对日期换算、出处核对、事项拆分、日历构造、
冲突判断和落盘全部是本地确定性代码，不调用任何模型。

---

## 八、已知边界，诚实说明

以下尚未解决，不夸大：

- 「半个月后」「半年后」等相对说法、区间日期、周期性时间、「原定 X 推迟至 Y」的改期语义，
  本地规则尚未完全覆盖，会标待确认或留给模型处理。
- 材料提取是开放集合，中文「要带什么」的写法近乎无限，无法保证穷尽。
  第六轮 48 条评测里材料漏抽 4 件、误抽 0 件，误提防线有效但覆盖面还不够。
- 部分通知在本地规则路径下拆不出事项，界面会显示「这条通知里没有拆出具体事项。」，
  此时可以点顶部「重新解析」，或在接模型路径下重试。
- 事项名已改为按原文动作生成（最后一轮 `prompts/101`），不再把没有提交要求的通知一律叫「提交材料」；
  但动作判断不出来的写法仍会谨慎回退成「待确认办理事项」或「参加活动」这类名称，
  48 条评测里事项名正确率 65.5%，见 `docs/eval-report.md`。
- D6 基线为五字段 118 / 160、全字段含材料 6 / 30，材料漏抽 7 件、误抽 8 件；解析专项后同批开发集回归
  提升为五字段 141 / 160、全字段含材料 21 / 30，材料漏抽和误抽均为 0 件。
  多事项、省略日期和独立样本泛化仍有偏差，不能把这批调参样本称为独立盲测。只公开匿名编号与统计，见
  `docs/real-data-regression-2026-12-16.md`，原始群通知不进公开仓库。
- 多句通知里偶尔出现日期或地点串到相邻事项的情况。
- 模型路径的准确率依赖使用者自己的 Key，交付材料里无法复现，
  README 中的接模型数字来自此前已经跑完并留档的批量报告。
- 数据只存本机浏览器，没有云同步，换设备不会带过去。
- 最终演示视频与技术说明 PDF 已按 `d06252a` 产出，7 分 30 秒 1080p MP4 与 22 页 A4 PDF；
  若本页开头的当前 HEAD 晚于 `d06252a`，说明在其上又做了小幅稳定性与证据补强，
  以 `git log --oneline` 与 `docs/upgrade-decision-2026-12-26.md` 列明的差异为准。
  仓库里保留写作提纲 `docs/tech-doc-outline.md` 与评审速览 `docs/feature-list.md`。

---

## 九、常见问题

**问：没有 DeepSeek Key 能跑吗？**
能。跳过第 3 步，全部核心功能可用，来源标签显示「本地识别」。这是无密钥演示模式。

**问：为什么解析结果和我预期的不一样？**
先点结果字段，看原文里被高亮的是哪句话。规则只能抽它认得的写法，
抽不到的字段会留空并标「待确认」，可以在界面上手动补齐。
`docs/eval-report.md` 里列了 48 种写法的实际表现。

**问：刷新之后数据还在吗？**
在，数据存在浏览器 localStorage。清理浏览器数据、换浏览器、用无痕窗口会丢失。

**问：示例数据会覆盖我自己的通知吗？**
不会，示例只往前插，且带「示例」标签，可以在筛选里单独看。

**问：模型调用失败会怎样？**
界面显示具体失败原因，原文完整保留，点「重新解析」可以重试，
不会把失败结果显示成一个看起来正常的解析结果。

**问：补充通知会不会自动改我保存的安排？**
不会，必须你手选原通知、确认对比表之后才更新，并且保留修改历史。

**问：`npm run build` 报错怎么办？**
先跑 42 条离线自检命令。本机曾遇到构建被安全软件的批量删除守卫打断，
与代码本身无关，把旧 `.next` 整体移走再构建即可。2026-12-16 已在无密钥干净副本实测
`npm run build` 通过，浏览器主链验收为 0 条断言失败。

**问：怎么确认数字不是编的？**
`npm run coverage` 和 `npm run eval` 都会现场重跑并生成报告，
不联网、不读密钥，报告里连哪条没抽到都列出来。

**问：在完全干净的机器上照这份 README 真的能跑起来吗？**
2026-11-05 实测过一次：把 `cffa508` 导出的源码 ZIP 解压到独立空目录，
该目录没有 `node_modules`、没有 `.next`、没有 `.env.local`，
`npm install --offline` 45 秒装好 42 个包（联网时装得慢一些，
README 里按 3 到 5 分钟估），随后 8 条代表性自检命令全部 `exit 0`、
`npm run build` `exit 0`、生产服务返回 HTTP 200、
`/api/parse` 在无密钥时返回 `no_key`，浏览器里仍完成了
「新增通知 → 解析 → 保存 → 工作台」整条路线，页面无脚本异常。
完整记录见交付目录 `01_源码与复现说明/干净环境复现记录.md`。
2026-12-16 又以 `25de8b9` 建立无密钥独立克隆，重新安装 42 个依赖包，
完成示例载入、新通知解析、原文核对、保存、详情办结、刷新持久化与办结核对清单，
真实浏览器 0 条断言失败，34 条离线命令与生产构建全部通过，见
`docs/self-check-2026-12-16-d5.md`。本轮公网克隆受当前网络限制，
改用与 `origin/master` 提交号一致的本地独立克隆；这是本机复现，不冒充第三方验收。

**问：怎么确认我看到的截图、文档和代码是同一个版本？**
先跑 `git rev-parse HEAD` 得到当前提交号，再用 `git log --oneline -10` 核对最近改动；
`cffa508` 只是省赛代码冻结点，不是当前版本，`git diff --stat cffa508..HEAD -- app scripts`
在国赛阶段会有代码差异，属正常迭代。
省赛基准截图文件名带 `2026-11-05` 与编号 146 到 163，
自检报告是 `docs/self-check-2026-11-05-round7.md`；
国赛新增截图从 `docs/screens/2026-12-` 起编号，版本对应关系见
`docs/upgrade-decision-2026-12-26.md`。
若代码目录出现差异，说明代码已更新，材料需要重新对应。
