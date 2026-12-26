本机在 36f5770 上实跑生产模块与读码核验的事实。

一、buildDeadlineDate("12月24日", null, new Date(2026, 11, 26, 12, 0)) 返回 2027-12-24 00:00，因为 app/lib/deadline.js 第 100 至 101 行在无年份月日早于 baseDate 时执行 year += 1。工作台事项卡据此显示「剩 362 天」，左侧通知列表却显示「已过期」。

二、buildDeadlineDate("12月28日", null, new Date(2026, 11, 26, 14, 54)) 返回 2026-12-28 00:00，app/components/ItemCard.js 第 36 至 40 行 remainingLabel 在 dateOnly 分支用 Math.floor((ts - now) / DAY_MS) 得 1，页面显示「剩 1 天」。按自然日应为 2 天，deadline.js 第 118 至 129 行 getRemainingDays 用 Date.UTC 零点差与 Math.round 算得 2。

三、ItemsPanel.js 第 366 至 371 行空地点时，若 item.materials 非空返回「见通知说明的办理入口」，否则返回「原文未提及办理入口」，并以 empty: true 渲染。AnalysisPanel.js 第 61 行对空字段统一显示「未识别」。实测写「具体地点另行通知」的通知，字段总览显示「地点：未识别」，事项卡显示「见通知说明的办理入口（原文未提及）」。

四、parseUserDateInput（deadline.js 第 35 至 78 行）是用户手输月日的严格解析，未来最近一次的跨年语义必须保留，不能改。

五、必须零回退的测试：test:calendar、test:manual-edit、test:sample、test:round7、test:relative-dates、test:reconcile-summary、verify:offline 47/47。
