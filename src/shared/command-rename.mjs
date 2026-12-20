import { postGameAction } from './game-request.mjs';

// The longest label sent. The game's own limit is not known (unverified); longer labels are refused here.
export const MAX_COMMAND_LABEL = 255;

// Renames (relabels) one incoming command, as the rename icon on Overviews > Incoming does:
// POST game.php?village=<current village>&screen=info_command&ajaxaction=edit_other_comment&id=<command>
// with form fields text and h. The request comes from a live game; the response shape is unverified, so
// any JSON without an `error` counts as done.
export async function renameCommand({ id, village, text, token, send }) {
  if (!/^\d+$/.test(String(id ?? ''))) throw new Error('Invalid command ID.');
  if (!/^\d+$/.test(String(village ?? ''))) throw new Error('Invalid village ID.');
  if (typeof text !== 'string' || !text.trim()) throw new Error('The new label is empty.');
  if (text.length > MAX_COMMAND_LABEL) throw new Error(`The new label is longer than ${MAX_COMMAND_LABEL} characters.`);
  if (typeof token !== 'string' || !token) throw new Error('Missing security token.');
  if (typeof send !== 'function') throw new Error('A request transport is required.');

  let response;
  try {
    response = await postGameAction({
      send,
      query: { village: String(village), screen: 'info_command', ajaxaction: 'edit_other_comment', id: String(id) },
      form: { text, h: token },
    });
  } catch {
    throw new Error('Rename request did not complete; check the label before retrying.');
  }
  if (!response.ok) throw new Error(`Rename request failed with HTTP ${response.status}.`);
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('Rename response was not valid JSON; check the label before retrying.');
  }
  if (result?.error) throw new Error(`The game refused the rename: ${[result.error].flat().join(' ')}`);
  return { id: String(id), text };
}
