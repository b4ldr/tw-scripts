export function mountTribalWarsDialog(document, { id, title, content, labelledBy, classPrefix = 'tw-script' }) {
  if (typeof id !== 'string' || !/^[a-z][a-z0-9-]*$/i.test(id)) throw new Error('A valid dialog ID is required.');
  const labelAttribute = labelledBy ? ` aria-labelledby="${labelledBy}"` : '';
  const gameDialog = document.defaultView?.Dialog;
  if (typeof gameDialog?.show === 'function' && typeof gameDialog?.close === 'function') {
    gameDialog.show(title, `<div id="${id}" class="${classPrefix}-game-dialog"${labelAttribute}>${content}</div>`);
    const element = document.getElementById(id);
    if (!element) {
      gameDialog.close();
      throw new Error('The Tribal Wars dialog did not open.');
    }
    return {
      element,
      gameManaged: true,
      close() {
        gameDialog.close();
        element.remove();
      },
    };
  }

  const element = document.createElement('dialog');
  element.id = id;
  element.className = `${classPrefix}-native-dialog`;
  if (labelledBy) element.setAttribute('aria-labelledby', labelledBy);
  element.innerHTML = content;
  document.body.prepend(element);
  try {
    element.showModal();
  } catch (error) {
    element.remove();
    throw error;
  }
  return {
    element,
    gameManaged: false,
    close() {
      element.close();
      element.remove();
    },
  };
}

export function notifyTribalWarsUI(document, type, message) {
  const method = type === 'error' ? 'ErrorMessage' : type === 'success' ? 'SuccessMessage' : null;
  const gameUI = document.defaultView?.UI;
  if (!method || typeof gameUI?.[method] !== 'function') return false;
  try {
    gameUI[method].call(gameUI, message);
    return true;
  } catch {
    return false;
  }
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}
