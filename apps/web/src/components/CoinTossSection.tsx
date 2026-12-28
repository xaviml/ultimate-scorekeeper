import type { GameConfig, TeamId } from '@scorekeeper/core';
import { useT } from '../i18n/useT';
import { CoinIcon } from './icons';
import { Section } from './Section';
import { Segmented, type SegmentOption } from './Segmented';
import { hintText } from './ui';

type CoinToss = Pick<GameConfig, 'startingOffense' | 'startingSide' | 'startingRatio'>;

/**
 * Who pulls, from which side and, for mixed with ABBA, on which ratio. Answered with
 * the captains in front of you, so the choices are the teams by name.
 */
export function CoinTossSection({
  toss,
  onChange,
  teams,
  division,
  mixedRule,
}: {
  toss: CoinToss;
  onChange: (patch: Partial<CoinToss>) => void;
  teams: SegmentOption<TeamId>[];
  /** These two only decide whether there is a starting ratio to ask about. */
  division: GameConfig['division'];
  mixedRule: GameConfig['mixedRule'];
}) {
  const { t } = useT();
  return (
    <Section title={t('coinToss')} icon={<CoinIcon size="w-4 h-4" />}>
      <p className={hintText}>{t('coinTossHelp')}</p>
      <Segmented
        label={t('startingOffense')}
        value={toss.startingOffense}
        options={teams}
        onChange={(startingOffense) => onChange({ startingOffense })}
      />
      <Segmented
        label={t('startingSide')}
        value={toss.startingSide}
        options={teams}
        onChange={(startingSide) => onChange({ startingSide })}
      />
      {division === 'mixed' && mixedRule === 'A' && (
        <Segmented
          label={t('startingRatio')}
          value={toss.startingRatio}
          options={[
            { value: 'female', label: t('ratioFemale') },
            { value: 'male', label: t('ratioMale') },
          ]}
          onChange={(startingRatio) => onChange({ startingRatio })}
        />
      )}
    </Section>
  );
}
