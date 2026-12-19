// Mock pages run only where they cannot be mistaken for the game: a local server or the published GitHub Pages site.
export function isTestHost(location) {
  const host = location.hostname;
  return ['localhost', '127.0.0.1', '[::1]'].includes(host) || host.endsWith('.github.io');
}
