import { CheckField } from './CheckField';
import { ChevronRightIcon } from './icons';
import { specSection, specTitle } from './ui';

/**
 * A card of the setup screen: `SectionCard`'s look plus folding to a one-line summary
 * and an on/off switch for the whole section.
 */
export function Section({
  id,
  title,
  icon,
  action,
  children,
  fold,
  summary,
  enabled,
  flat = false,
}: {
  /** An anchor, so the Start bar can scroll to the section that is holding it up. */
  id?: string;
  title: string;
  /** A glyph from the icon set, drawn before the title in the accent. */
  icon?: React.ReactNode;
  /** A small control in the heading's right-hand corner, for a section with no on/off. */
  action?: React.ReactNode;
  children: React.ReactNode;
  /**
   * Folds the section to its heading and `summary` — the rules, which are set once a
   * tournament and then only glanced at. The whole heading is the toggle, through a
   * transparent button laid over it (so the heading stays a heading, with its own
   * name), named "Expand/Collapse {title}" for a screen reader.
   */
  fold?: { open: boolean; onToggle: () => void; label: string };
  /** One line that stands in for the folded contents: "15 pts · 100 min · CAP +1". */
  summary?: React.ReactNode;
  /**
   * An on/off for the whole section, drawn as an unlabelled switch in the heading's
   * top-right corner. Off folds the section down to its title: there is nothing in it
   * left to set, and the values stay as they were for when it is switched back on.
   */
  enabled?: { checked: boolean; onChange: (checked: boolean) => void; label: string };
  /** In a dialog, which is already a panel: split by a hairline rather than boxed. */
  flat?: boolean;
}) {
  const on = !enabled || enabled.checked;
  const canOpen = fold !== undefined && on;
  const open = on && (!fold || fold.open);
  const heading = (
    <h2 className={`${specTitle} flex items-center gap-2`}>
      {icon && (
        <span aria-hidden="true" className="shrink-0">
          {icon}
        </span>
      )}
      {title}
    </h2>
  );
  return (
    <section
      id={id}
      className={`${flat ? 'border-t border-line pt-3 space-y-3' : specSection} scroll-mt-4`}
    >
      <div className="relative flex items-center gap-3">
        <div className="flex-1 min-w-0">
          {heading}
          {summary && !open && (
            <div className="mt-1 text-xs leading-snug text-chalk/60 truncate">{summary}</div>
          )}
        </div>
        {canOpen && (
          <button
            type="button"
            className="absolute inset-0 w-full"
            aria-expanded={fold.open}
            aria-label={fold.label}
            onClick={fold.onToggle}
          />
        )}
        {enabled && (
          // Above the fold button, so the switch takes its own taps.
          <div className="relative z-10 -my-1.5 shrink-0">
            <CheckField
              variant="switch"
              label={enabled.label}
              labelHidden
              checked={enabled.checked}
              onChange={enabled.onChange}
            />
          </div>
        )}
        {action && <div className="relative z-10 shrink-0">{action}</div>}
        {canOpen && (
          // pointer-events-none: rotated, the chevron is transformed, which lifts it
          // above the fold button laid over the heading — and would swallow the tap.
          <span
            aria-hidden="true"
            className={`pointer-events-none shrink-0 text-chalk/50 transition-transform ${fold.open ? 'rotate-90' : ''}`}
          >
            <ChevronRightIcon size="w-4 h-4" />
          </span>
        )}
      </div>
      {open && children}
    </section>
  );
}
