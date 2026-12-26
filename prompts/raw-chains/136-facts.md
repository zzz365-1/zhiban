本机在 fb040d9 上直接 import 生产模块实跑核验的事实。

输入一：演练定于12月9日下午3点在南区宿舍楼前集合，请全体同学携带毛巾参加。
extractNotice 总清单 materials = ["毛巾"]，deadline = "12月9日"，time = "15:00"，location = "南区宿舍楼"。
buildItems 事项名 = "参加演练"，materials = []，status.materials = "not_applicable"。
期望事项 materials 含 "毛巾" 且 status.materials = "ok"。

输入二：关于户外活动的通知\n请携带毛巾参加活动。
extractNotice 总清单 materials = ["毛巾"]，buildItems 事项材料含 "毛巾"。此条保持不回退。

输入三：不用带一寸照片，需带学生证。
extractNotice 总清单 materials = ["学生证"]，buildItems 事项名 = "提交学生证"，materials = [["学生证"]]。此条保持不回退。

现有代码位置：noticeItems.js 的 mergeEventCarryItems 调用 sanitizeMaterialList(local?.materials) 未传宽松参数，严格版 MATERIAL_NAME_SUFFIX 不含 "毛巾"，导致显式携带物被丢。buildFallbackItems 在显式携带句使用 sanitizeMaterialList(..., { loose: true })。
