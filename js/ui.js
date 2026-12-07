/** Pequeñas piezas de interfaz compartidas: iconos, ventanas y avisos. */

export const ICONS = {
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="3.5" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="3.5" cy="18" r="1" fill="currentColor" stroke="none"/></svg>',
  filters: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4"/></svg>',
  locate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5M12 17.5v.2"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4.5 21c.8-4 3.5-6 7.5-6s6.7 2 7.5 6"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 4-6 2v14l6-2 6 2 6-2V4l-6 2-6-2Z"/><path d="M9 4v14M15 6v14"/></svg>',
  photo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5L5 20"/></svg>'
};

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(',');

export function getFocusable(container) {
  return Array.from(container.querySelectorAll(FOCUSABLE)).filter((element) => {
    if (element.hidden || element.getAttribute('aria-hidden') === 'true') return false;
    return element.getClientRects().length > 0;
  });
}

export function trapFocus(event, container) {
  if (event.key !== 'Tab') return;
  const focusable = getFocusable(container);
  if (!focusable.length) {
    event.preventDefault();
    container.focus();
    return;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (!container.contains(document.activeElement)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
    return;
  }
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export function createSheetController({ sheet, backdrop, title, body, closeButton }) {
  let lastFocused = null;
  let onCloseCallback = null;
  let dismissible = true;
  let open = false;

  function focusSheet() {
    sheet.focus();
  }

  function openSheet({
    title: nextTitle,
    content,
    className = '',
    initialFocus = null,
    dismissible: isDismissible = true,
    onClose = null
  }) {
    lastFocused = document.activeElement;
    onCloseCallback = onClose;
    dismissible = isDismissible;
    title.textContent = nextTitle;
    body.innerHTML = content;
    sheet.className = `sheet ${className}`.trim();
    sheet.hidden = false;
    backdrop.hidden = false;
    document.body.classList.add('overlay-open');
    open = true;

    const target = initialFocus ? sheet.querySelector(initialFocus) : null;
    requestAnimationFrame(() => {
      if (!open) return;
      if (target && target.isConnected) target.focus();
      else sheet.focus();
    });
  }

  function update({ title: nextTitle, content }) {
    if (typeof nextTitle === 'string') title.textContent = nextTitle;
    if (typeof content === 'string') body.innerHTML = content;
  }

  function close() {
    if (!open) return;
    const callback = onCloseCallback;
    open = false;
    onCloseCallback = null;
    sheet.hidden = true;
    backdrop.hidden = true;
    body.innerHTML = '';
    document.body.classList.remove('overlay-open');
    if (lastFocused?.isConnected) lastFocused.focus();
    if (callback) callback();
  }

  closeButton.addEventListener('click', close);
  backdrop.addEventListener('click', () => {
    if (dismissible) close();
  });

  document.addEventListener('keydown', (event) => {
    if (!open) return;
    if (event.key === 'Escape' && dismissible) {
      event.preventDefault();
      close();
      return;
    }
    trapFocus(event, sheet);
  });

  return {
    open: openSheet,
    update,
    close,
    focus: focusSheet,
    get isOpen() {
      return open;
    }
  };
}

export function showToast(message, type = 'success', duration = 4800) {
  const region = document.getElementById('toast-region');
  if (!region) return;

  while (region.children.length >= 3) region.firstElementChild?.remove();

  const toast = document.createElement('div');
  toast.className = `toast${type === 'error' ? ' toast--error' : type === 'info' ? ' toast--info' : ''}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

  const icon = document.createElement('span');
  icon.className = 'toast__icon';
  icon.innerHTML = type === 'error' ? ICONS.alert : type === 'info' ? ICONS.locate : ICONS.check;

  const text = document.createElement('span');
  text.textContent = message;

  toast.append(icon, text);
  region.append(toast);
  window.setTimeout(() => toast.remove(), duration);
}

export function announce(message) {
  const region = document.getElementById('sr-status');
  if (!region) return;
  region.textContent = '';
  window.setTimeout(() => {
    region.textContent = message;
  }, 40);
}

export function setButtonBusy(button, busy, busyLabel = 'Un momento…', { spinner = false } = {}) {
  if (!button) return;
  if (busy) {
    if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');

    if (spinner) {
      if (!('originalLabel' in button.dataset)) {
        button.dataset.originalLabel = button.getAttribute('aria-label') || '';
      }
      button.innerHTML = '<span class="spinner" aria-hidden="true"></span>';
      if (busyLabel) button.setAttribute('aria-label', busyLabel);
    } else {
      button.textContent = busyLabel;
    }
  } else {
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      delete button.dataset.originalHtml;
    }
    if ('originalLabel' in button.dataset) {
      if (button.dataset.originalLabel) {
        button.setAttribute('aria-label', button.dataset.originalLabel);
      } else {
        button.removeAttribute('aria-label');
      }
      delete button.dataset.originalLabel;
    }
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }
}
