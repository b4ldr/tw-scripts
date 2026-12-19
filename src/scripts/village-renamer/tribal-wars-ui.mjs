import { mountTribalWarsDialog as mountSharedDialog } from '../../shared/tribal-wars-ui.mjs';

export { notifyTribalWarsUI } from '../../shared/tribal-wars-ui.mjs';

export function mountTribalWarsDialog(document, { title, content }) {
  return mountSharedDialog(document, { id: 'village-renamer-preview', title, content, labelledBy: 'village-renamer-title', classPrefix: 'renamer' });
}
