function httpUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) {
      return url.href;
    }
  } catch {
    return '';
  }
  return '';
}

const configOrigin = location.origin === 'https://kinext.github.io'
  ? 'https://ksjves.com'
  : '';
const dashboardConfig = location.protocol === 'file:' ? Promise.resolve(null) :
  fetch(`${configOrigin}/api/public`, { credentials: 'omit', signal: AbortSignal.timeout(5000) })
    .then(response => response.ok ? response.json() : null)
    .catch(() => null);
