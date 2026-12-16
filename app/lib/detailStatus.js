/**
 * 通知详情顶部状态。
 * 模型补充失败不等于整条解析失败：本地规则已经留下可用结果时，
 * 继续展示待确认或草稿，模型错误原因由结果区横幅单独说明。
 */
export function hasUsableAnalysis(analysis) {
  if (!analysis || typeof analysis !== "object") return false;
  if (Array.isArray(analysis.items) && analysis.items.length > 0) return true;
  if (Array.isArray(analysis.materials) && analysis.materials.length > 0) return true;
  return [
    "deadline",
    "eventDate",
    "location",
    "title",
    "summary",
    "category",
  ].some((key) => {
    const value = analysis[key];
    return value !== null && value !== undefined && String(value).trim() !== "";
  });
}

export function getNoticeDetailStatus({ parsing, selectedId, analysis }) {
  if (parsing) return "解析中";
  if (selectedId) return "已保存";
  if (analysis && analysis._aiErrorCode && !hasUsableAnalysis(analysis)) {
    return "解析失败";
  }
  const items = analysis && Array.isArray(analysis.items) ? analysis.items : [];
  const pending = items.some(
    (item) =>
      item &&
      item.status &&
      Object.values(item.status).some((value) => value === "pending")
  );
  if (pending) return "待确认";
  return analysis ? "草稿" : "待解析";
}
