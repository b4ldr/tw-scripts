export async function renameVillage({ id, name, token, send }) {
  if (!/^\d+$/.test(String(id)) || !String(id)) throw new Error('Invalid village ID.');
  if (typeof name !== 'string' || !name.trim()) throw new Error('Invalid village name.');
  if (typeof token !== 'string' || !token) throw new Error('Missing security token.');
  if (typeof send !== 'function') throw new Error('A request transport is required.');

  const query = new URLSearchParams({ village: String(id), screen: 'main', ajaxaction: 'change_name' });
  const body = new URLSearchParams({ text: name, h: token });
  let response;
  try {
    response = await send(`/game.php?${query}`, {
      method: 'POST',
      headers: {
        'Accept': 'application/json, text/javascript, */*; q=0.01',
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'TribalWars-Ajax': '1',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body,
    });
  } catch {
    throw new Error('Rename request did not complete; verify the village before retrying.');
  }
  if (!response.ok) throw new Error(`Rename request failed with HTTP ${response.status}; verify the village before retrying.`);

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('Rename response was not valid JSON; verify the village before retrying.');
  }
  if (result?.response?.raw !== name) {
    throw new Error('Rename was not confirmed; verify the village before retrying.');
  }
  return { id: String(id), name: result.response.raw };
}