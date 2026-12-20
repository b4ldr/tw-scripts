// `parameters` must also match, for example { mode: 'units' } for one tab of a screen.
export function isGameScreen(location, screen, parameters = {}) {
  if (location.pathname !== '/game.php') return false;
  const search = new URLSearchParams(location.search);
  if (search.get('screen') !== screen) return false;
  return Object.entries(parameters).every(([key, value]) => search.get(key) === String(value));
}

export function getGameScreenUrl(location, screen, parameters = {}) {
  if (typeof screen !== 'string' || !/^[a-z0-9_]+$/i.test(screen)) throw new Error('A valid game screen is required.');
  const current = new URL(location.href);
  const target = new URL('/game.php', current.origin);
  for (const key of ['village', 't']) {
    const value = current.searchParams.get(key);
    if (value !== null) target.searchParams.set(key, value);
  }
  for (const [key, value] of Object.entries(parameters)) {
    if (value === undefined || value === null || value === '') target.searchParams.delete(key);
    else target.searchParams.set(key, String(value));
  }
  target.searchParams.set('screen', screen);
  return target.href;
}

export function ensureGameScreen(window, screen, parameters = {}) {
  if (isGameScreen(window.location, screen, parameters)) return true;
  window.location.assign(getGameScreenUrl(window.location, screen, parameters));
  return false;
}
