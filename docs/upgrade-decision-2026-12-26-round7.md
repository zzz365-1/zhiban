# 第七轮升级决策与验收（2026-12-26）

输入：《知办作品复审总结》（85.0/100，基线 `fb040d9`）第六节 P1 与 P2 建议。上一轮已完成 P0（一）事项层显式携带物分配不变量，本轮按用户要求继续完成 P1（三）（四）与 P2（五），P0（二）三类不伪造证据仍按用户明确决定舍弃。

## 一、筛选结论

| 复审建议 | 结论 | 理由 |
| --- | --- | --- |
| P1（三）同步提交文档数字与视频版本对应 | **采用（调整）** | 04/05 两份 Word 与 README 数字全部同步到本轮最终 HEAD，并在 04 与 05 中写明演示视频主体对应 `d06252a` 及两者落差；不补录、不剪接视频，不伪造新增画面 |
| P1（四）拆分大型模块 | **采用** | 在不改任何行为、不改对外导出集合、不改测试静态断言的前提下，按真实 AI 迁移表把三个核心 lib 机械搬迁为同目录领域子模块，原入口保留同名导出转发；`app/page.js` 只下沉四个未被锁定的纯函数，被锁定的 `sourceLabel` 原地保留 |
| P2（五）窄屏布局、阶段式进度反馈、本地数据导入导出 | **采用** | 375px 导航两行两列、主链按行两行布局，解析期间显示对应真实执行阶段的文字，新增纯本机备份与恢复弹窗，按 id 去重不覆盖且坏文件整份拒绝 |
| P0（二）独立真实样本、五人试用、人工耗时对照 | **舍弃** | 用户已明确拒绝伪造，当前无真实参与者与新增独立样本，继续如实写明未开展 |

## 二、真实 AI 协作链（137–140）

四条新链全部由 `scripts/ai-patch.mjs` 调用 `deepseek-chat` 产出，会话原文、单轮回复与本机回传追问原样归档，不补写对话，不改写 AI 原话。

| 链 | 提示词与会话 | 往返 | 真实红→绿纠偏 |
| --- | --- | --- | --- |
| I（137）窄屏布局 | `prompts/137-narrow-screen-layout.md`、`prompts/raw-chains/137-narrow-screen-layout.json` | 3 | 375px 浏览器实测发现 `grid-flow-col` 按列填充使阅读顺序变成 1/3/5 与 2/4，改为 `grid-cols-3` 按行两行后恢复 1/2/3 与 4/5 |
| J（138）阶段式进度反馈 | `prompts/138-parse-stage-feedback.md`、`prompts/raw-chains/138-parse-stage-feedback.json` | 4 | 批量循环 `baseOpts` 扩成多行对象后触发 `test:round5` 与 `test:round6` 两条静态断言报红，第三、四轮改为保留单行声明与 `parseOne(t, baseOpts)` 字面调用、原地补 `signal` 与 `onStage` 后全绿 |
| K（139）本机备份与恢复 | `prompts/139-local-backup.md`、`prompts/raw-chains/139-local-backup.json` | 4 | 第二轮输出触顶截断，第三轮单独补 `app/page.js` 接线；浏览器实测坏文件提示在导出后残留，第四轮在 `handleExportClick` 开头清理旧错误与预览 |
| L（140）大模块拆分边界 | `prompts/140-module-split-boundary.md`、`prompts/raw-chains/140-module-split-boundary.json` | 3 | 按锁定清单给出迁移表后，落位 `sourceLabel` 时 `test:round6` 报 `source === "rule"` 缺失，确认该字面量归属 `sourceLabel` 后原样搬回 `app/page.js`，其余四个纯函数留在 `app/page.helpers.js` |

## 三、关键改动

- **窄屏与桌面布局**：`app/components/SideNav.js` 导航区在 `lg` 以下由横向滚动改为 `grid-cols-2` 两行两列；`app/components/MainChainBoundary.js` 主链在 `md` 以下为 `grid-cols-3` 按行两行（前 3 步一行、后 2 步一行），`md` 以上仍五列单行。按钮文案、点击行为与组件 props 不变。
- **阶段式进度反馈**：`app/lib/parseOne.js` 新增可选 `onStage`，只在本地规则整理、真正调用模型与结果合并三个真实边界上报；`app/page.js` 用 `parseStage` 状态并在完成、异常与取消时清空；`app/components/NewNoticeDialog.js` 仅在解析中显示一行 `role="status"` 阶段文字，无假百分比。
- **本机备份与恢复**：新增 `app/lib/localBackup.js`（导出信封 `app`/`format`/`version`/`exportedAt`/`count`/`notices`，`parseBackup` 逐条校验且坏文件整份拒绝，`planImport` 按 `id` 判重不覆盖）与 `app/components/BackupDialog.js`（导出为带日期 JSON 文件，导入前预览将新增与跳过条数，确认后合并）；`app/page.js` 顶部新增「备份与恢复」入口。全程零网络请求。
- **核心模块保真拆分**：`extractNotice.js` 2418 → 269 行，拆出 `extractNotice.time.js`、`location.js`、`material.js`；`noticeItems.js` 1837 → 230 行，拆出 `noticeItems.classify.js`、`normalize.js`、`items.js`；`noticePatch.js` 999 → 361 行，拆出 `noticePatch.extract.js`、`match.js`；`app/page.js` 四个未锁定纯函数下沉到 `app/page.helpers.js`。三个主入口 `export` 集合拆前拆后逐字一致（3 / 10 / 5 个），所有内部搬迁保持原文一字不改，外部 import 按引用复制到各子模块。

## 四、验收结果

- **离线校验**：`npm run verify:offline` 纳入 47 条，现场连续两次复跑均为 `pass=47/47 fail=0`。此前同版本一次完整套件内 `test:coverage-crlf` 曾受本机安全删除守卫偶发清理临时目录干扰报 `pass=46/47`，单独复跑 `npm run test:coverage-crlf` **10/10** 含坏实现精确报红；属本机沙箱守卫的偶发干扰，非代码缺陷，未通过放宽断言掩盖。
- **关键测试**：`npm run test:local-backup` 34/34 含两条金丝雀、`npm run test:material-invariant` 17/17、`npm run test:negative-material` 28/28、`npm run test:round5` 52/52、`npm run test:round6` 53/53、`npm run test:round7` 132/0、`npm run test:accuracy` 54 条、`npm run check:prompt` 180 份违规 0、`npm run check:regex` 40 文件干净、`npm run build` exit 0。
- **真实浏览器**：七组彩排合计 **126 条断言 0 失败**。新增 `scripts/rehearsal-p1p2.mjs` 19/19，涵盖 375px 导航两行两列无横滚、主链两行阅读顺序、1600px 桌面不变、解析阶段文字、备份导出与导入预览、重复导入跳过、坏文件报错与导出后旧提示清除；既有六组 107 条全部零回退。
- **隐私扫描**：本轮 45 份新增文件真实密钥、本机绝对路径、姓名与手机号 0 命中。

## 五、视频与版本对应

演示视频 `03_知办-演示视频-d06252a-1920x1080.mp4` 主体对应 `d06252a`（7 分 30 秒、1080p、AI 协同段 155 秒）。本轮代码与提交在其后继续演进，落差可用现场命令 `git rev-list --count d06252a..HEAD` 核对。本机没有视频编码工具，按不伪造、不剪接原则不补录增量片段，版本对应关系在 `04_知办-作品介绍.docx` 与 `05_知办-README复现.docx` 中如实写明，代码、测试与原始会话链作为独立可核证据。
