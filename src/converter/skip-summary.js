export function skipSummary(payload, generated = false) {
  if (!Number.isInteger(payload?.skipped_count) || payload.skipped_count <= 0
      || !Number.isInteger(payload?.count) || payload.count < 0) return null;
  const reasons = Object.entries(payload.skip_reasons || {})
    .filter(([reason, count]) => reason.trim() && Number.isInteger(count) && count > 0);
  return {
    text: `${generated ? '已生成' : '可用'} ${payload.count} 个，已跳过 ${payload.skipped_count} 个`,
    reasons,
  };
}
