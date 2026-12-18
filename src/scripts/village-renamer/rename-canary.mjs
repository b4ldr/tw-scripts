import { renameVillage } from './rename.mjs';

export async function renameCanary({ village, confirm, validate, getToken, send, force = false }) {
  if (!village || !/^\d+$/.test(String(village.id)) || typeof village.name !== 'string' ||
      typeof village.proposedName !== 'string' || !village.proposedName.trim() ||
      typeof confirm !== 'function' || typeof validate !== 'function' ||
      typeof getToken !== 'function' || typeof send !== 'function') {
    throw new Error('A valid village, confirmation, validation, token provider, and transport are required.');
  }
  const selection = Object.freeze({
    id: String(village.id),
    name: village.name,
    proposedName: village.proposedName,
    coordinates: village.coordinates || '',
  });
  if (village.unassigned) return { status: 'unassigned', village: selection };
  if (!force && selection.name === selection.proposedName) return { status: 'unchanged', village: selection };
  if (!await confirm(selection, { force })) return { status: 'cancelled', village: selection };
  await validate(selection);
  const token = getToken();
  await renameVillage({ id: selection.id, name: selection.proposedName, token, send });
  return { status: 'renamed', village: selection };
}