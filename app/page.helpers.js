// 主页面的纯工具函数，从 app/page.js 机械搬迁而来，逻辑与原文一致。

export function deriveTitle(text) {
  const lines = String(text || "").split(String.fromCharCode(10));
  for (const line of lines) {
    const t = line.split(String.fromCharCode(13)).join("").trim();
    if (t) return t.length > 30 ? t.slice(0, 30) + "…" : t;
  }
  return "未命名通知";
}

export function makeId(seed) {
  return (
    "n_" +
    Date.now().toString(36) +
    "_" +
    (seed !== undefined ? seed : "") +
    "_" +
    Math.random().toString(36).slice(2, 6)
  );
}

export function filterNotices(notices, query, category) {
  let result = notices;
  const q = query.trim();
  if (q) {
    result = result.filter(
      (n) =>
        (n.title && n.title.includes(q)) || (n.text && n.text.includes(q))
    );
  }
  if (category && category !== "全部") {
    // 示例不是一个分类字段，它标在通知最外层的来源上，要单独比
    if (category === "示例") {
      result = result.filter((n) => n.source === "示例");
    } else {
      result = result.filter(
        (n) => n.analysis && n.analysis.category === category
      );
    }
  }
  return result;
}

// 从通知里挑出所有待确认的事项，摊成工作台待确认区要用的事件形状。
// 字段状态和摊平事件那个模块保持一致：优先分析结果里的 items，没有再退回最外层。
export function buildPendingItems(notices) {
  const out = [];
  for (const n of Array.isArray(notices) ? notices : []) {
    const items =
      (n.analysis && n.analysis.items) || n.items || [];
    items.forEach((item, idx) => {
      const status = item && item.status;
      if (!status) return;
      const hasPending = Object.values(status).some((v) => v === "pending");
      if (!hasPending) return;
      out.push({
        noticeId: n.id,
        noticeTitle: n.title,
        itemIndex: idx,
        name: item.name,
        ts: null,
        location: item.location || "",
        materials: Array.isArray(item.materials) ? item.materials : [],
        progress: "待确认",
        timeType: item.timeType || "deadline",
      });
    });
  }
  return out;
}
