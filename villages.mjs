export function extractVillages(root) {
  const elements = [...root.querySelectorAll('.quickedit-vn')];
  if (elements.length === 0) throw new Error('No villages found on this page.');

  const ids = new Set();
  return elements.map((element) => {
    const id = element.getAttribute('data-id');
    const label = element.querySelector('.quickedit-label');
    const name = label?.getAttribute('data-text');
    if (!id || !/^\d+$/.test(id) || !name?.trim()) {
      throw new Error('A village is missing a valid ID or name.');
    }
    if (ids.has(id)) throw new Error(`Duplicate village ID: ${id}.`);
    ids.add(id);

    const coordinates = label.textContent.match(/\((\d+\|\d+)\)\s*K\d+\s*$/)?.[1] ?? '';
    return { id, name, coordinates };
  });
}