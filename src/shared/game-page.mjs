export function isGameScreen(location, screen) {
  return location.pathname === '/game.php' && new URLSearchParams(location.search).get('screen') === screen;
}