import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

const DIALOG = '[role="dialog"]';
const CONTROLS = 'a[href], button, input, select, textarea, [tabindex="0"]';

/** What had the focus when each dialog opened, by the dialog's panel. */
const openers = new WeakMap<Element, Element | null>();

/**
 * Whether this is the dialog on top. They all share one z-index and are rendered where
 * they are opened, so the last one in the document is the one drawn over the others. A
 * page kept mounted under another may have a dialog open too, which nobody can see.
 */
function isInnermost(panel: Element) {
  const shown = [...document.querySelectorAll(DIALOG)].filter((d) => !d.closest('[hidden]'));
  return shown[shown.length - 1] === panel;
}

/**
 * The focus goes back to what opened the dialog. When that was a row of another dialog
 * that closed as this one opened (a menu's), it goes to what opened that one.
 */
function returnFocus(panel: Element) {
  let opener = openers.get(panel);
  while (opener && !opener.isConnected) {
    const from = opener.closest(DIALOG);
    opener = from && openers.get(from);
  }
  if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
}

/** Focuses the first control that takes it: a disabled or undrawn one does not. */
function focusFirst(controls: HTMLElement[]) {
  for (const control of controls) {
    control.focus();
    if (document.activeElement === control) return;
  }
}

/**
 * The keyboard's side of a dialog: Escape, the focus kept inside, and given back at the
 * end. The browser's own `<dialog>` does most of this, but Safari has it only since iOS
 * 15.4 and jsdom has no `showModal`.
 *
 * `onEscape` is called only while this is the innermost dialog. `focusEdge` is for the
 * two stops before and after the panel, which Tab reaches when it runs out of controls.
 */
export function useDialogKeyboard(panelRef: RefObject<HTMLElement>, onEscape: () => void) {
  // Read while rendering: by the time an effect runs, a field with `autoFocus` has it.
  const [opener] = useState(() => document.activeElement);

  const focusEdge = (edge: 'first' | 'last') => {
    const panel = panelRef.current;
    if (!panel) return;
    const controls = [...panel.querySelectorAll<HTMLElement>(CONTROLS)];
    // First the panel, so that the focus stays inside even if no control takes it.
    panel.focus({ preventScroll: true });
    focusFirst(edge === 'first' ? controls : controls.reverse());
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const panel = panelRef.current;
    // `defaultPrevented`: something inside took the key (an open list), or another
    // dialog did and has already gone, which would leave this one as the innermost.
    if (!panel || e.defaultPrevented || e.isComposing || !isInnermost(panel)) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      // Held down, it would go on to close the dialogs underneath.
      if (!e.repeat) onEscape();
    } else if (e.key === 'Tab' && !panel.contains(document.activeElement)) {
      // The focus was lost: a press on the backdrop, or a control that is gone.
      e.preventDefault();
      focusEdge(e.shiftKey ? 'last' : 'first');
    }
  };

  const latest = useRef(onKeyDown);
  useLayoutEffect(() => {
    latest.current = onKeyDown;
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => latest.current(e);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    openers.set(panel, opener);
    return () => {
      // Still there: StrictMode runs effects twice.
      if (panel.isConnected) return;
      // Whatever took the focus meanwhile (another dialog's field) keeps it. A panel
      // does not count: a press on a nested dialog's backdrop focuses the one around it.
      const focused = document.activeElement;
      if (focused === document.body || focused?.matches(DIALOG)) returnFocus(panel);
    };
  }, [panelRef, opener]);

  // The panel takes the focus and not its first field, which would bring up a phone's
  // keyboard. After every render, because a dialog that moves on to its next step
  // removes the button that was pressed.
  useEffect(() => {
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement) && isInnermost(panel)) {
      panel.focus({ preventScroll: true });
    }
  });

  return { focusEdge };
}
