# 139 本机通知数据导入导出

## 背景

复审报告 P2 提出提供本地数据导入导出，回应 localStorage 单机存储下清缓存或换设备导致数据不可用的边界。本机核对 `app/page.js` 与 `app/lib/noticeMigrate.js` 确认当前只有 `zhiban.notices.v1` 一个本地键，页面没有备份入口。本轮用一次真实对话式 AI 协作落地纯本机备份，不引入账号、云同步或网络传输。

## 本机已核验事实

- `app/page.js` 中 `const STORAGE_KEY = "zhiban.notices.v1"`，初始化时 `JSON.parse` 后用 `migrateNotice` 逐条迁移，写回走 `persistNotices(list)`。
- `app/lib/noticeMigrate.js` 导出 `migrateNotice(n)`，会为没有 `items` 的旧通知补出事项，其余字段原样保留。
- `AppHeader` 有 `right` 插槽，page.js 已在其内放「载入演示案例」与「示例通知」两个按钮，新增入口可直接加在该插槽，无需改 `AppHeader.js`。
- 弹窗基础组件是 `app/components/ui/ZbUI.js` 的 `Modal` 与 `Button`，`Modal` 签名 `{ open, title, onClose, children, footer, width }`。

## 硬约束

- 只新建 `app/lib/localBackup.js` 与 `app/components/BackupDialog.js`，并在 `app/page.js` 增加入口与接线。
- 纯本机文件读写，不发任何网络请求，不引入依赖。
- 导出内容含应用标识、格式版本、导出时间与通知数组；导入先校验结构，坏文件要给可读错误，不能污染现有数据。
- 导入按通知的 `id` 去重，已有条目原样保留，只追加新条目，并在确认前告知将新增的条数。
- 不改 `STORAGE_KEY`、`migrateNotice`、`persistNotices` 与任何解析判定。
- Prompt 正文只能用逗号句号问号，写完跑 `npm run check:prompt`。

## 验收

- 真实浏览器里导出得到 JSON 文件，清空本机通知后再导入能完整恢复，重复导入不新增重复条目，坏文件给出错误提示。
- 全量离线校验与既有浏览器彩排零回退，生产构建 exit 0，隐私扫描 0 命中。

## Prompt

```
我的通知和办理记录都只存在这台电脑的浏览器里，前两天清了一次缓存，之前整理好的通知全没了，换台电脑也看不到。我希望在页面上加一个数据备份入口，能把本机所有通知导出成一个文件存起来，以后再把这个文件选进来就能把通知导回去。导出文件里要写清楚是哪天导出的，导入的时候先告诉我会新增几条，别把已经存在的通知覆盖掉，也别把坏文件当成好文件读进去。按钮放在顶部就行，不要动原来整理成文字和新手教程的位置，也不要联网同步，数据只留在本机。
```
