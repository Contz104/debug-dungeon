/**
 * DEBUG DUNGEON — Accessible Toast Notifier
 */

export function showToast(message, { durationMs = 2600 } = {}) {
  const stack = document.getElementById('dd-toast-stack');
  if (!stack) return;

  const toast = document.createElement('div');
  toast.className = 'dd-toast';
  toast.setAttribute('role', 'status');
  toast.textContent = message;
  stack.appendChild(toast);

  window.setTimeout(() => {
    toast.remove();
  }, durationMs);
}
