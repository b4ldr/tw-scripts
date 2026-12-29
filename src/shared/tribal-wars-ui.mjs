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

// Base CSS for a script dialog opened with mountTribalWarsDialog: an opaque, scrollable box in the game's colours.
// Without the game's Dialog (and on mock pages) it is a native <dialog>, which has no background of its own.
export function dialogStyles(id, classPrefix, { width = 860 } = {}) {
  if (!/^[a-z][a-z0-9-]*$/i.test(id) || !/^[a-z][a-z0-9-]*$/i.test(classPrefix)) throw new Error('A valid dialog ID and class prefix are required.');
  const size = `min(${Number(width)}px, calc(100vw - 24px))`;
  return `
    #${id} { box-sizing: border-box; width: ${size}; max-width: calc(100vw - 24px); max-height: calc(100vh - 24px); max-height: calc(100dvh - 24px); padding: 16px; overflow: auto; border: 1px solid #9d8b69; border-radius: 4px; background: #f4e4bc; color: #281e14; font: 14px/1.4 sans-serif; text-align: left; }
    #${id}.${classPrefix}-native-dialog { position: fixed; inset: 0; margin: auto; box-shadow: 0 8px 28px rgba(0, 0, 0, 0.3); }
    #${id}.${classPrefix}-game-dialog { max-height: min(80vh, 720px); }
    #${id}::backdrop { background: rgba(0, 0, 0, 0.5); }`;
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
