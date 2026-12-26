# 演示视频成片说明（代码基线 b78bb58，按重录脚本四段全新制作 2026-12-26）

## 一、成片规格与版本

- 文件：`03_知办-演示视频-b78bb58-1920x1080.mp4`（本地制作留痕 `tmp/zhiban-demo-round12-1920x1080.mp4`，合成脚本 `tmp/build-video-script-round12.py`，分批语音脚本 `tmp/synth-chunk-round12.py`）
- 规格：1920×1080、25fps、H.264 yuv420p、AAC 44.1 kHz 立体声中文语音旁白（121 kb/s，平均音量 -22.1 dB，峰值 -4.3 dB）、时长 **6 分 58 秒（418.03 秒）**，符合 5–8 分钟 1080p MP4 要求。
- 画面：所有截图与证据屏按 1920×1080 **铺满输出，周边不留空白边框**；底部仅保留一条半透明烧录字幕，按像素宽度换行，不截断句子、不遮挡关键字段。
- 代码基线：`b78bb58`。当前 HEAD 与提交总数以 `git rev-parse --short HEAD`、`git rev-list --count HEAD` 现场核对；`b78bb58` 之后 `app/` 零差异，`scripts/` 仅新增链 R 现场生成的独立模块 `scripts/live-material-normalizer.mjs`（182 行，不参与生产链路），可用 `git diff b78bb58..HEAD -- app scripts` 核对。相对旧视频基线 `d06252a` 的提交差以 `git rev-list --count d06252a..HEAD` 现场核对。

## 二、按《知办-重录演示视频脚本》A/B/C/D 四段组织

| 段 | 内容 | 实测时长 | 真实素材来源 |
| --- | --- | --- | --- |
| A 片头与主链实操 | 封面定位、欢迎页办理路线预览、五步教程、虚构助学金补充认定通知导入、报送材料与评审会两条事项、原文定位、保存、补充通知手选关联、逐字段差异确认、变更记录与日历刷新 | 137.81 秒（2 分 18 秒） | 当场真实 CDP 点击与输入的 16 张 1920×1080 截图（`tmp/video-shots-round12/`，抓图脚本 `tmp/capture-script-round12.mjs`） |
| B AI 协同连续实录 | 第 146 号链两轮真实 `deepseek-chat` 协作：学生第一人称需求原文逐字呈现、模型第一轮真实完整回复滚动展示、本机 `node scripts/live-material-normalizer.mjs` 第一轮实跑、第二轮导出与边界追问原文、模型第二轮真实回复、本机第二轮实跑 | **182.46 秒（3 分 02 秒）** | `prompts/146-live-material-normalizer.md`、`prompts/raw-chains/146-user-turn/p2.md`、`prompts/raw-chains/146-live-material-normalizer.json`、`prompts/raw-chains/replies/.ai-out-146-p1.md`、`prompts/raw-chains/replies/.ai-out-146-p2.md`、`tmp/video-round12/test-p1.txt`、`tmp/video-round12/test-p2.txt`。生成模块 `scripts/live-material-normalizer.mjs` 两轮均 8/8 断言通过，提交 `6900c14` 已推送 |
| C 工程证据实跑 | GitHub 真实提交历史与 Prompt 链索引、`npm run verify:offline` 47/47、`npm run test:round8-browser` 21/21、归一化模块 8/8 | 57.87 秒（58 秒） | 当场复跑终端输出 `tmp/video-evidence-round12/01-tests.txt` 与真实 GitHub 页面截图（`tmp/capture-github-round12.mjs`） |
| D 边界说明与片尾 | 自备密钥与无密钥规则降级、48 条混合评测集 24/48 与独立评测组 7/24、无年份跨年边界、仓库与复现入口 | 39.90 秒（40 秒） | 真实指标与诚实边界说明 |

- 句间停顿：沿用「语音先于画面」流程，先裁掉每段 TTS 首尾自带静音再按真实语音长度加 0.65–0.80 秒短停顿定画面时长。`silencedetect` 实测 29 段静音，最长 **1.24 秒**、合计 **18.4 秒（占 4.4%）**；相比初版 146.3 秒（40%）、上一版 37.6 秒（9.5%）进一步收紧。
- 本版**不再混入初赛 C1–C6 旧片**，全片口播与画面数字均为当前阶段真实口径，不存在历史阶段数字与当前版本混排。

## 三、诚实边界（不摆拍、不伪造）

- B 段是真实调用 `deepseek-chat` 两轮生成的完整协作记录，逐字呈现归档提示词原文、模型完整回复原文与本机两轮测试输出，以打字机与滚动方式动态展示；**不是真人实时手输 Prompt 的连续屏幕录像**。
- 讲解口播按重录脚本台词改编为如实表述，由中文机器合成语音承载，**非真人配音、无真人出镜口播**；烧录字幕与口播逐段对齐。
- 若赛事规则严格要求「不少于 2 分钟真人实时手输 Prompt 的 AI 协同录屏」，仍由参赛学生本人用 Windows 截图工具真实录制并替换，不代录、不剪接、不伪造。
- 评测上限如实公开：48 条混合评测集全字段正确 24/48，独立评测组 7/24；五人试用、人工耗时对照与新独立真实样本评测未开展，不列入评分证据。

## 四、隐私与可复现

- 全部演示输入为虚构「2026 年秋季国家助学金补充认定」与「资格评审会改期」通知，不含真实群聊原文、姓名、手机号、学号、本机私有路径或 API 密钥；文本隐私扫描 0 命中。
- 镜头抓取脚本 `tmp/capture-script-round12.mjs`、`tmp/capture-github-round12.mjs`，本版合成脚本 `tmp/build-video-script-round12.py` 与现场终端输出 `tmp/video-evidence-round12/` 为本地制作留痕；素材均来自仓库内已公开文件与现场命令输出，可按 05 文档十分钟复现步骤自行核对。
