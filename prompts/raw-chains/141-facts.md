本机在 36f5770 上实跑与读码核验的事实。

一、示例通知 sample_1 标题《关于报送国家助学金申请材料的通知》载入后，详情页事项清单显示「这条通知里没有拆出具体事项」，工作台与补充通知弹窗显示 2 个事项。localStorage 键 zhiban.notices.v1 中该通知 items 有 2 条，analysis.items 为空或缺失。

二、app/components/AnalysisPanel.js 第 439 行，ItemsPanel 的 items 属性写死为 Array.isArray(analysis.items) ? analysis.items : []。组件签名见第 110 行，已接收 selectedNotice。

三、app/lib/sampleNotices.js 的 buildSampleNotices(now) 构造 6 条示例，注释写明不走真实解析流程直接构造 analysis 和 deadlineDate。6 条样例的 analysis 均无 items 字段。sample_1 的 analysis.materials 写死为 ["国家助学金申请表", "家庭经济困难证明", "复印件"]，deadlineDate 为 atTime(tomorrow, 17, 0).getTime()。

四、app/lib/routeEvents.js 第 25 至 28 行注释说明 analysis.items 与 n.items 可能一新一旧，路由已做回退。shareText.js 与补充通知流程同样做了回退，仅详情面板遗漏。

五、scripts/test-sample-notices.mjs 锁定 6 条样例的 id 为 sample_1 到 sample_6，锁定 sample_2 与 sample_6 的 deadlineDate、formatRemaining 文案、getTodoItems 条数，以及 sample_1 的 analysis.deadline 与 analysis.eventDate 等字段。改动必须保持既有断言全过。

六、验收口径为详情页打开示例 sample_1 显示 2 个事项且与工作台一致，test:sample-notices、test:round7、verify:offline 零回退。
