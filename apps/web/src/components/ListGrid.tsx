import type { ReactNode } from 'react';

/**
 * A list split by hairlines, for the inside of a card: one column on a phone, two on a
 * tablet and three on a computer. Its items are `<li>`s with the hairline on top
 * (`listGridItem`), and what sticks out above the first row of them is cut off here, however
 * many columns there are. `beside` is for a card with another beside it, which has room for
 * two.
 */
export function ListGrid({ children, beside = false }: { children: ReactNode; beside?: boolean }) {
  return (
    <div className="mt-1 overflow-hidden">
      <ul
        className={`-mt-px grid grid-cols-1 gap-x-8 md:grid-cols-2 ${beside ? '' : 'lg:grid-cols-3'}`}
      >
        {children}
      </ul>
    </div>
  );
}
