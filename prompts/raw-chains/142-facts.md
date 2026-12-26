本机在 36f5770 上实跑生产模块与读码核验的事实。

一、输入原文：关于报送国家助学金申请材料的通知\n各学院：\n请各学院于12月27日下午5点前将《国家助学金申请表》和家庭经济困难证明复印件报送至学生资助管理中心A301办公室。评审会定于12月28日举行，具体安排另行通知。

二、extractNotice 实跑输出 materials = ["《国家助学金申请表", "家庭经济困难证明复印件"]，location = "学生资助管理中心A301办公室"，deadline = "12月27日"。

三、buildItems 实跑输出第一条事项 name = "提交《国家助学金申请表"，materials = [{"name":"《国家助学金申请表","ready":false},{"name":"家庭经济困难证明复印件","ready":false}]。

四、期望 materials = ["《国家助学金申请表》", "家庭经济困难证明复印件"]，事项名与摘要材料都保留完整成对书名号，不出现孤立 "复印件"。

五、app/lib/extractNotice.material.js 第 69 行 PUNCT_CHARS = "。，、；：！？.,;:!?（）()【】「」《》<>"，第 152 至 153 行 trimPunctuation 会把两端出现在 PUNCT_CHARS 里的字符删掉。第 9 行 MATERIAL_WORDS 含独立 "复印件"，第 14 行含 "身份证复印件" 等完整词；第 648 行起有相邻后缀合并逻辑。

六、141 链已把 app/lib/sampleNotices.js 中 sample_1 的 analysis.materials 与事项材料同步为 ["《国家助学金申请表》", "家庭经济困难证明复印件"]，抽取层需与这一口径一致。

七、必须零回退的测试：test:negative-material 28/28，test:material-invariant 17/17，test:round7 132/0，test:accuracy 54 条，coverage 八个关键数值，eval 48 条，verify:offline 47/47。
