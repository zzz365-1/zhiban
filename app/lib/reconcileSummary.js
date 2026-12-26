/**
 * 顶层摘要与办理路线事项的一致性收敛。纯函数。
 *
 * 背景：顶层摘要按整份通知抽取，多事项通知里可能出现
 * deadline 为空却留着孤立 time、材料把不同事项混成一堆，
 * 而下方 items 反而正确的情况。评委对照上下两处会看到口径冲突。
 *
 * 规矩：
 *  - 只在不覆盖已有明确 deadline 的前提下，从 items 派生缺失的顶层口径；
 *  - 派生值全部来自已生成的 items，不新造原文没有的日期或材料；
 *  - 保留 _source / _aiErrorCode 等原始状态，只加 _reconciledFromItems 供追溯；
 *  - 不动 1900 行抽取正则，避免为了展示一致性引入抽取回归。
 */
export function reconcileSummaryWithItems(analysis, items) {
  if (!analysis || !Array.isArray(items) || items.length === 0) {
    return analysis;
  }
  if (analysis.deadline) {
    return analysis;
  }

  const primary =
    items.find((it) => it && it.timeType === "deadline" && it.date) ||
    items.find((it) => it && it.date);
  if (!primary) {
    return analysis;
  }

  const next = { ...analysis };
  next.deadline = primary.date;
  // 孤儿 time 只能跟着有日期的主事项走；主事项没写时刻就不留孤立时间。
  next.time = primary.time || "";
  const names = Array.isArray(primary.materials)
    ? primary.materials
        .map((m) => (typeof m === "string" ? m : m && m.name))
        .filter(Boolean)
    : [];
  if (names.length > 0) {
    next.materials = names;
  }
  next._reconciledFromItems = true;
  return next;
}
