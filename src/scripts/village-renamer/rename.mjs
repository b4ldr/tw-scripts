import { postGameAction } from '../../shared/game-request.mjs';

export async function renameVillage({ id, name, token, send }) {
  if (!/^\d+$/.test(String(id)) || !String(id)) throw new Error('Invalid village ID.');
  if (typeof name !== 'string' || !name.trim()) throw new Error('Invalid village name.');
  if (typeof token !== 'string' || !token) throw new Error('Missing security token.');
  if (typeof send !== 'function') throw new Error('A request transport is required.');

  let response;
  try {
    response = await postGameAction({
      send,
      query: { village: String(id), screen: 'main', ajaxaction: 'change_name' },
      form: { text: name, h: token },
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