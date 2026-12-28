import type { GameConfig } from '@scorekeeper/core';
import type { StartingTimeStatus } from '../hooks/useStartingTime';
import { useT } from '../i18n/useT';
import { CheckField } from './CheckField';
import { errorText, fieldLabel, hintText, inputClass } from './ui';

type Venue = Pick<GameConfig, 'fieldNumber' | 'startingTime'>;

/**
 * Where and when a game is played. It returns bare fields, to be spaced by the card
 * they are put in.
 */
export function VenueFields({
  venue,
  onChange,
  start,
}: {
  venue: Venue;
  onChange: (patch: Partial<Venue>) => void;
  /** `useStartingTime(venue.startingTime)`, called by the screen that starts the game. */
  start: StartingTimeStatus;
}) {
  const { t } = useT();
  const { ready, minutesToStart } = start;
  const startsIn =
    minutesToStart === null
      ? null
      : minutesToStart < 60
        ? `${minutesToStart} ${t('unitMin')}`
        : minutesToStart % 60 === 0
          ? `${Math.floor(minutesToStart / 60)} h`
          : `${Math.floor(minutesToStart / 60)} h ${minutesToStart % 60} ${t('unitMin')}`;

  return (
    <>
      <div>
        <label className={fieldLabel}>{t('fieldNumber')}</label>
        <input
          className={inputClass}
          maxLength={20}
          value={venue.fieldNumber}
          onChange={(e) => onChange({ fieldNumber: e.target.value })}
        />
      </div>

      <CheckField
        variant="switch"
        label={t('startingTimeEnabled')}
        checked={venue.startingTime.enabled}
        onChange={(enabled) => onChange({ startingTime: { ...venue.startingTime, enabled } })}
      />
      {venue.startingTime.enabled && (
        <div>
          <label className={fieldLabel}>{t('startingTimeLabel')}</label>
          <input
            type="time"
            className={inputClass}
            value={venue.startingTime.time}
            onChange={(e) =>
              onChange({ startingTime: { ...venue.startingTime, time: e.target.value } })
            }
          />
          {!ready && <p className={errorText}>{t('startingTimeInPast')}</p>}
          {/* How far away it is, so 14:00 typed for 16:00 is caught here rather
              than when the countdown looks odd. */}
          {startsIn !== null && <p className={hintText}>{t('startsIn', { d: startsIn })}</p>}
        </div>
      )}
    </>
  );
}
