本机在 848dd77 上实跑干净浏览器与读码核验的事实。

一、用全新的 Edge 无痕配置打开 http://127.0.0.1:3000/welcome，页面下方办理路线预览卡第一张事项提交《国家助学金申请表》和家庭经济困难证明复印件的材料二栏实测为 [object Object]、[object Object]。第二张事项参加评审会的时间一栏实测为 12月28日 00:00，而原文只写了 12月28日举行，具体安排另行通知。

二、app/lib/sampleNotices.js 第 107 行 supportItems 第一项 materials 是对象数组，元素形如 { name: "《国家助学金申请表》", ready: false } 与 { name: "家庭经济困难证明复印件", ready: false }。同文件第 196 行通知顶层 materials 是字符串数组 ["《国家助学金申请表》", "家庭经济困难证明复印件"]。

三、app/lib/routeEvents.js 第 62 行 materials 取值是 (n.analysis && n.analysis.materials) || []，第 95 行 materials 取值是 item.materials || []，两处原样透传没有归一化。第 90 至 91 行事件对象已经提供 hasExplicitTime 布尔值与 timeNote 文案，timeNote 在无具体时刻时为 NO_TIME_NOTE 对应的具体时刻未说明。

四、app/components/WelcomeScreen.js 第 16 至 23 行 formatEventTime(ts) 无条件拼出 hh:mm。第 198 行预览卡调用 formatEventTime(ev.ts)。第 217 行直接执行 ev.materials.join("、")。

五、app/components/WelcomeScreen.js 第 80 至 83 行 handleTrySample 按 existingIds 过滤，只插入本地不存在的 ID，导致本地已有旧版 sample_1 等示例时点体验示例不会替换旧条目。

六、工作台与详情页已修好同名同款示例的展示，本轮不要改动工作台卡片、详情页、解析正则与测试文件。要求 routeEvents.js 出口把 materials 归一化为字符串数组，WelcomeScreen.js 消费端也做一次字符串归一化双保险，formatEventTime 尊重 hasExplicitTime 与 timeNote，handleTrySample 仅替换 id 以 sample_ 开头的内置示例并保留用户自建通知与改期记录。

七、verify:offline 47/47 与 npm run build exit 0 必须保持，正则一律用字符类。
