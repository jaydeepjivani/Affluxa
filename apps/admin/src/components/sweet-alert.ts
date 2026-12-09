'use client';

import Swal from 'sweetalert2';

type DialogTheme = {
  danger: string;
  accent: string;
  ok: string;
  background: string;
  color: string;
  muted: string;
};

const FALLBACK_THEME: DialogTheme = {
  danger: 'oklch(0.55 0.19 25)',
  accent: 'oklch(0.52 0.2 275)',
  ok: 'oklch(0.55 0.13 155)',
  background: '#ffffff',
  color: '#18181b',
  muted: '#6e7881',
};

/** Colors from the Clear+ theme wrapper, so dialogs follow light and dark mode. */
function readTheme(): DialogTheme {
  if (typeof document === 'undefined') return FALLBACK_THEME;
  const root = document.querySelector<HTMLElement>('[data-theme]') ?? document.body;
  const style = getComputedStyle(root);
  const pick = (name: string, backup: string) => style.getPropertyValue(name).trim() || backup;
  return {
    danger: pick('--p-bad', FALLBACK_THEME.danger),
    accent: pick('--p-acc', FALLBACK_THEME.accent),
    ok: pick('--p-ok', FALLBACK_THEME.ok),
    background: pick('--p-card', FALLBACK_THEME.background),
    color: pick('--p-ink', FALLBACK_THEME.color),
    muted: pick('--p-mute', FALLBACK_THEME.muted),
  };
}

function themed(intent: 'danger' | 'accent' | 'ok') {
  const theme = readTheme();
  const confirmButtonColor = intent === 'danger' ? theme.danger : intent === 'ok' ? theme.ok : theme.accent;
  return {
    background: theme.background,
    color: theme.color,
    confirmButtonColor,
    cancelButtonColor: theme.muted,
    buttonsStyling: true,
    reverseButtons: true,
    didOpen: applyAppFont,
  };
}

const DIALOG_TEXT = '.swal2-title, .swal2-html-container, button.swal2-styled';

/** The popup is mounted on body, outside the page theme, so copy that theme's font. */
function applyAppFont(popup: HTMLElement) {
  if (typeof document === 'undefined') return;
  const source = document.querySelector<HTMLElement>('[data-theme]') ?? document.body;
  const family = getComputedStyle(source).fontFamily.trim();
  if (!family) return;
  popup.style.fontFamily = family;
  popup.querySelectorAll<HTMLElement>(DIALOG_TEXT).forEach((node) => {
    node.style.fontFamily = family;
  });
}

/** Warning dialog with Cancel. Resolves true only when the confirm button is pressed. */
export async function confirmAction(options: {
  title: string;
  text: string;
  confirmText?: string;
  danger?: boolean;
}): Promise<boolean> {
  const result = await Swal.fire({
    ...themed(options.danger ? 'danger' : 'accent'),
    title: options.title,
    text: options.text,
    icon: 'warning',
    showCancelButton: true,
    focusCancel: Boolean(options.danger),
    confirmButtonText: options.confirmText ?? 'Confirm',
    cancelButtonText: 'Cancel',
  });
  return result.isConfirmed;
}

/** Success notice used after a completed delete. */
export async function notifySuccess(title: string, text: string): Promise<void> {
  await Swal.fire({
    ...themed('ok'),
    icon: 'success',
    title,
    text,
    confirmButtonText: 'OK',
    showCancelButton: false,
  });
}

/** Error notice used when a delete fails. */
export async function notifyError(title: string, text: string): Promise<void> {
  await Swal.fire({
    ...themed('danger'),
    icon: 'error',
    title,
    text,
    confirmButtonText: 'OK',
    showCancelButton: false,
  });
}
