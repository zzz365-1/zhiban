# 138 解析阶段式进度反馈

## 背景

复审报告 P2 提出模型请求采用非流式响应，缺少阶段式进度反馈。本机核对 `app/lib/parseOne.js`、`app/page.js`、`app/components/NewNoticeDialog.js` 确认：解析期间界面只有「解析中…」和按钮 loading，用户不知道程序当前在做本地规则整理还是模型核对。本轮用一次真实对话式 AI 协作补上对应真实阶段的文字反馈，不使用假进度百分比。

## 本机已核验事实

- `parseOne(text, options)` 先跑 `normalizeChineseDate` 与 `extractNotice` 本地规则，再判断 `isRuleResultGood`，不够好才 `callAIExtract`，失败则回退 `rule_fallback`。
- `app/page.js` 的 `handleParse` 在调用 `parseOne` 前后只设置布尔 `parsing`，`parseOne` 返回后再跑 `buildItems` 与 `reconcileSummaryWithItems`。
- `NewNoticeDialog` 的 `parsing` 只驱动按钮 loading 与禁用态，没有阶段说明；单条模式解析期间该弹窗保持打开直到解析完成。

## 硬约束

- 只改 `app/lib/parseOne.js`、`app/page.js`、`app/components/NewNoticeDialog.js` 三个文件。
- 阶段必须对应代码真实执行位置，禁止虚构百分比或假进度条。
- 不改 `parseOne` 的返回值结构与任何解析判定，不改 `NewNoticeDialog` 既有 props 与日期草稿逻辑。
- 保持 `setParsing`、`AbortController` 与请求序号的竞态防护不变。
- Prompt 正文只能用逗号句号问号，写完跑 `npm run check:prompt`。

## 验收

- 真实浏览器里点开始解析时能看到随真实步骤变化的阶段文字，解析结束阶段文字消失。
- `test:round6`、`test:round7`、`test:material-invariant` 与全量离线校验零回退，生产构建 exit 0。

## Prompt

```
我用知办解析通知的时候，点完开始解析只能看到一个转圈和解析中三个字，不知道它现在是在本地整理，还是在等模型核对，有时候等两三秒就忍不住再点一次。我查了一下，程序其实先在本地按规则整理时间地点和材料，只有本地拿不准的时候才去请模型核对，拿到结果以后再生成办理事项并回原文核对。我希望弹窗里能把这三步真实进度用一行文字告诉我，走到哪一步就显示哪一步，别给我假百分比，也别改解析结果和原来的防重复点击逻辑。解析一完成这行提示就收掉，日期输入框打字时的原有行为也别动。只给我这三个文件的改动片段，别重发整个文件，也别动别的文件。
```
