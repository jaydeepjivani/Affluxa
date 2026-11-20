import type { FormEvent } from 'react';

/**
 * React 19 calls form.reset() after a `<form action={fn}>` action finishes. For forms
 * whose fields are controlled by React state that reset only rewinds the DOM: radios
 * and <select>s jump back to their first-rendered values while state (and what the
 * UI says) keeps the edits — so the next submit would post the wrong values. Cancel
 * the reset; the state is the source of truth, and a successful save remounts the form.
 */
export function keepControlledValues(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
}
