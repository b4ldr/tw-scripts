export function proposeNames(villages, { mode, name = '', names = [], numbered = false, force = false }) {
  if (!Array.isArray(villages)) throw new Error('Villages must be a list.');

  const preserved = new Map();
  const usedNumbers = new Set();
  let availableNames;
  if (mode === 'same' || mode === 'numbered') {
    const trimmedName = name.trim();
    if (!trimmedName) throw new Error('Enter a village name.');
    availableNames = villages.map(() => trimmedName);
    if (mode === 'numbered' && !force) {
      villages.forEach((village, index) => {
        const match = village.name?.match(/^(\d{4,}) (.+)$/);
        if (match && match[2] === trimmedName) {
          preserved.set(index, village.name);
          usedNumbers.add(match[1].replace(/^0+/, '') || '0');
        }
      });
    }
  } else if (mode === 'unique') {
    availableNames = names.map((entry) => entry.trim()).filter(Boolean);
    if (!availableNames.length) throw new Error('Enter at least one unique name.');
    const candidates = new Set(availableNames.map((entry) => entry.toLocaleLowerCase()));
    if (candidates.size !== availableNames.length) {
      throw new Error('Unique names must not contain duplicates.');
    }
    if (!force) {
      const claimed = new Set();
      villages.forEach((village, index) => {
        const match = numbered ? village.name?.match(/^(\d{4,}) (.+)$/) : null;
        const currentName = numbered ? match?.[2] : village.name;
        const key = currentName?.toLocaleLowerCase();
        if (numbered && match) {
          preserved.set(index, village.name);
          claimed.add(key);
          claimed.add(village.name.toLocaleLowerCase());
          usedNumbers.add(match[1].replace(/^0+/, '') || '0');
        } else if (!numbered && key && candidates.has(key) && !claimed.has(key)) {
          preserved.set(index, village.name);
          claimed.add(key);
        }
        if (numbered && !match && village.name) claimed.add(village.name.toLocaleLowerCase());
      });
      availableNames = availableNames.filter((entry) => !claimed.has(entry.toLocaleLowerCase()));
    }
    if (force && availableNames.length < villages.length) {
      throw new Error('Force requires one distinct name per village.');
    }
    if (!numbered && !force && availableNames.length < villages.length - preserved.size) {
      throw new Error('Enable number prefixes to use fewer names than villages.');
    }
  } else {
    throw new Error('Select a naming mode.');
  }

  let nextNumber = 1;
  let nextName = 0;
  return villages.map((village, index) => {
    if (preserved.has(index)) return { ...village, proposedName: preserved.get(index) };
    if (mode === 'unique' && nextName >= availableNames.length) return { ...village, proposedName: village.name, unassigned: true };
    let prefix = '';
    if (mode === 'numbered' || (mode === 'unique' && numbered)) {
      while (usedNumbers.has(String(nextNumber))) nextNumber += 1;
      prefix = `${String(nextNumber).padStart(4, '0')} `;
      nextNumber += 1;
    }
    return { ...village, proposedName: `${prefix}${availableNames[nextName++]}` };
  });
}