export function proposeNames(villages, { mode, name = '', names = [], numbered = false }) {
  if (!Array.isArray(villages)) throw new Error('Villages must be a list.');

  let selectedNames;
  if (mode === 'same' || mode === 'numbered') {
    const trimmedName = name.trim();
    if (!trimmedName) throw new Error('Enter a village name.');
    selectedNames = villages.map(() => trimmedName);
  } else if (mode === 'unique') {
    selectedNames = names.map((entry) => entry.trim()).filter(Boolean);
    if (new Set(selectedNames.map((entry) => entry.toLocaleLowerCase())).size !== selectedNames.length) {
      throw new Error('Unique names must not contain duplicates.');
    }
    if (selectedNames.length < villages.length) {
      throw new Error('Enter at least one distinct name per village.');
    }
  } else {
    throw new Error('Select a naming mode.');
  }

  return villages.map((village, index) => ({
    ...village,
    proposedName: `${mode === 'numbered' || (mode === 'unique' && numbered) ? `${String(index + 1).padStart(4, '0')} ` : ''}${selectedNames[index]}`,
  }));
}