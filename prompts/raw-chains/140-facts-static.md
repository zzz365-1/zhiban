本机 grep scripts/test-round6.mjs 与 scripts/test-round7.mjs 得到的全部静态源码断言清单。

对 app/page.js 的锁定：
test-round6 第 230 行起按 "function handleConfirmSplit" 切出函数体做断言。
test-round6 锁定 /buildItems\(t,\s*baseOpts\)/ 与 /reconcileSummaryWithItems\(r\.analysis,\s*items\)/。
test-round6 锁定 "parseOne(t, baseOpts)"，/source === "rule"/，"typeof span === "string""，"Number.isInteger(s)"，/handleBatchSave[\s\S]*?items\s*:/，"onSave={handleSave}"，"canSave={!dirty && batchSavable > 0 && !parsing}"。
test-round6 第 423 行金丝雀 "绝不存在的占位串第六轮"。
test-round7 锁定 "checkBatchDuplicates(kept, notices)"，"it.skip !== true && it.analysis"，"onSkip={handleToggleBatchSkip}"，"keep: it.keep === true"，"const again = checkDuplicate(item.text, seen);"，"if (!item || !item.analysis) continue;"，!pageSrc.includes("isDuplicate(")，'endTimeSource: value ? "user" : null'，"handleParse({ forceImport: true })"，"opts && opts.forceImport === true"，"!allowDuplicate && !forceImport"，"!opts.forceImport"，"onFieldClick={(span) => handleHighlightSpan(span)}"，金丝雀 "绝不存在的第七轮占位串"。

对 app/lib/noticeItems.js 的锁定：
test-round7 第 228 行锁定 '"完成本季青年大学习网上主题团课"'。

对 app/lib/extractNotice.js 与 app/lib/noticePatch.js：
两个测试脚本没有读取源码文本做静态断言，只有 import。

其余：scripts/verify-offline.mjs 动态枚举 package.json 全部 test: 与 check: 脚本并逐条跑。
