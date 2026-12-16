/**
 * 统一详情结果区与工作台事项的办结记录规则。
 * 完成时保留本机完成时间和原文依据，撤销或其他进度时清除这两字段。
 */
export function applyCompletionProgress(
  item,
  nextProgress,
  fallbackText = "",
  now = new Date()
) {
  const source = item && typeof item === "object" ? item : {};
  const patch = { progress: nextProgress };

  if (nextProgress === "已办理") {
    const completedAt = now instanceof Date ? now : new Date(now);
    patch.completedAt = completedAt.toISOString();
    patch.completedEvidence =
      (source.evidence && source.evidence.quote) ||
      source.quote ||
      fallbackText ||
      "";
  } else {
    patch.completedAt = null;
    patch.completedEvidence = null;
  }

  return { ...source, ...patch };
}
