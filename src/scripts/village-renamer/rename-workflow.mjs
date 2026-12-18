export async function applyRenames({ proposals, confirm, rename, shouldStop = () => false, force = false }) {
  if (!Array.isArray(proposals) || typeof confirm !== 'function' || typeof rename !== 'function' || typeof shouldStop !== 'function') {
    throw new Error('A preview, confirmation, and rename function are required.');
  }

  const ids = new Set();
  const changes = proposals.map((village) => {
    const id = String(village.id);
    if (!/^\d+$/.test(id) || ids.has(id) || typeof village.name !== 'string' ||
      typeof village.proposedName !== 'string' || !village.proposedName.trim() ||
      (village.unassigned !== undefined && typeof village.unassigned !== 'boolean') ||
      (village.unassigned && village.name !== village.proposedName)) {
      throw new Error('The preview contains an invalid or duplicate village.');
    }
    ids.add(id);
    return Object.freeze({ id, name: village.name, proposedName: village.proposedName, ...(village.unassigned ? { unassigned: true } : {}) });
  }).filter((village) => !village.unassigned && (force || village.name !== village.proposedName));

  Object.freeze(changes);
  if (changes.length === 0) return { status: 'unchanged', results: [] };
  if (!await confirm(changes)) return { status: 'cancelled', results: [] };

  const results = changes.map((village) => ({ ...village, status: 'pending' }));
  for (const result of results) {
    if (shouldStop()) return { status: 'stopped', results };
    try {
      await rename(result);
      result.status = 'renamed';
    } catch (error) {
      result.status = 'unconfirmed';
      result.error = error instanceof Error ? error.message : 'Rename was not confirmed.';
      return { status: 'interrupted', results };
    }
  }
  return { status: 'completed', results };
}