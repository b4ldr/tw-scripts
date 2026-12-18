export function prepareRestore(current, saved) {
  if (!Array.isArray(current) || !Array.isArray(saved) || saved.length === 0) {
    throw new Error('The saved backup does not contain villages.');
  }
  const savedNames = new Map();
  for (const village of saved) {
    if (!village || !/^\d+$/.test(String(village.id)) || typeof village.name !== 'string' || !village.name.trim() || savedNames.has(String(village.id))) {
      throw new Error('The saved backup contains an invalid or duplicate village.');
    }
    savedNames.set(String(village.id), village.name);
  }
  const currentIds = new Set(current.map((village) => String(village.id)));
  const missing = [...savedNames.keys()].filter((id) => !currentIds.has(id));
  if (missing.length) throw new Error(`The current page is missing ${missing.length} villages from this backup. No changes were made.`);
  return current.filter((village) => savedNames.has(String(village.id))).map((village) => ({
    ...village,
    proposedName: savedNames.get(String(village.id)),
  }));
}