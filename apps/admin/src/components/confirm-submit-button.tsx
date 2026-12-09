'use client';

import { useRef, type ComponentProps, type MouseEvent } from 'react';
import { Button } from '@affluxa/ui';
import { confirmAction } from '@/components/sweet-alert';

/** Destructive or sensitive submit button. Confirms with SweetAlert before the form posts. */
export function ConfirmSubmitButton({
  message,
  children,
  ...props
}: ComponentProps<typeof Button> & { message: string }) {
  const allowSubmit = useRef(false);

  async function onClick(event: MouseEvent<HTMLButtonElement>) {
    if (allowSubmit.current) {
      allowSubmit.current = false;
      return;
    }
    event.preventDefault();
    const button = event.currentTarget;
    const confirmed = await confirmAction({
      title: 'Please confirm',
      text: message,
      confirmText: 'Continue',
      danger: true,
    });
    if (!confirmed || !button.form) return;
    allowSubmit.current = true;
    button.form.requestSubmit(button);
  }

  return (
    <Button {...props} type="submit" onClick={onClick}>
      {children}
    </Button>
  );
}
