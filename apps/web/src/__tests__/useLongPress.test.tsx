import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useLongPress } from '../hooks/useLongPress';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

// Two fingers landing on a score panel: the first press's hold used to survive the
// release and undo the goal the tap had just recorded.
it('does not fire the hold after two overlapping presses are released', () => {
  const onTap = vi.fn();
  const onHold = vi.fn();
  function Button() {
    return <button {...useLongPress(onTap, onHold)}>panel</button>;
  }
  render(<Button />);
  const el = screen.getByRole('button');
  fireEvent.pointerDown(el);
  fireEvent.pointerDown(el);
  fireEvent.pointerUp(el);
  fireEvent.pointerUp(el);
  fireEvent.click(el);
  act(() => void vi.advanceTimersByTime(1000));
  expect(onTap).toHaveBeenCalledTimes(1);
  expect(onHold).not.toHaveBeenCalled();
});
