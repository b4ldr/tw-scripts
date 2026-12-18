const DIALOG_ID = 'village-renamer-preview';

export function mountTribalWarsDialog(document, { title, content }) {
  const gameDialog = document.defaultView?.Dialog;
  if (typeof gameDialog?.show === 'function' && typeof gameDialog?.close === 'function') {
    gameDialog.show(title, `<div id="${DIALOG_ID}" class="renamer-game-dialog" aria-labelledby="village-renamer-title">${content}</div>`);
    const element = document.getElementById(DIALOG_ID);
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
  element.id = DIALOG_ID;
  element.className = 'renamer-native-dialog';
  element.setAttribute('aria-labelledby', 'village-renamer-title');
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
