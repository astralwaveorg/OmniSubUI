export function snapshotIsFresh(snapshot, expiresAt, now = Date.now()) {
  return !!snapshot && (!expiresAt || Number(expiresAt) * 1000 > now);
}

export async function previewSources(recipe, {
  snapshot, expiresAt, send = fetch, now = Date.now(), signal,
  onSnapshotExpired = () => {}, isCurrent = () => true,
} = {}) {
  // Snapshot metadata belongs to this request, never inherit a stale recipe token.
  const { snapshot: ignored, ...input } = recipe;
  let token = snapshotIsFresh(snapshot, expiresAt, now) ? snapshot : null;
  if (snapshot && !token) onSnapshotExpired();
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await send('/api/links', {
      signal, method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...input, action: 'preview_sources', ...(token ? { snapshot: token } : {}) }),
    });
    const result = await response.json();
    if (!isCurrent()) return null;
    if (response.ok) return result;
    const expired = response.status === 422 && (result.code === 'snapshot_expired'
      || result.error === '预览已过期，请重新预览。');
    if (expired && token && attempt === 0) {
      token = null;
      onSnapshotExpired();
      continue;
    }
    throw new Error(result.error || '整批预览失败');
  }
}
