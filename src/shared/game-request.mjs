export function postGameAction({ send, query, form }) {
  if (typeof send !== 'function') throw new Error('A request transport is required.');
  return send(`/game.php?${new URLSearchParams(query)}`, {
    method: 'POST',
    headers: {
      'Accept': 'application/json, text/javascript, */*; q=0.01',
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'TribalWars-Ajax': '1',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: new URLSearchParams(form),
  });
}