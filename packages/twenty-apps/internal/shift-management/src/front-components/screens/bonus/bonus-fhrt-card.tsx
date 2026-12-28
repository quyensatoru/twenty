import { useRef, useState } from 'react';
import { t } from 'twenty-sdk/front-component';

import { type BonusMemberInput } from '../../../types/bonus-rows';
import { type BonusMemberSheet } from '../../../types/bonus-sheet';
import { computeAverageSeconds } from '../../../utils/compute-bonus-month.util';
import { ShiftButton } from '../../components/shift-button';
import { ShiftCheckbox } from '../../components/shift-checkbox';
import { ShiftTextInput } from '../../components/shift-text-input';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import {
  BODY_CELL_STYLE,
  BonusSection,
  HEADER_CELL_STYLE,
} from './bonus-layout';
import { formatFhrtSeconds, parseFhrtSeconds } from './utils/bonus-view.util';

type Draft = { mida: string; bloy: string; isPolicyViolation: boolean };

const readSeconds = (text: string): number | null => {
  const parsed = parseFhrtSeconds(text);

  return parsed.ok ? parsed.seconds : null;
};

const toDraft = (member: BonusMemberSheet): Draft => ({
  mida: formatFhrtSeconds(member.midaSeconds),
  bloy: formatFhrtSeconds(member.bloySeconds),
  isPolicyViolation: member.isPolicyViolation,
});

// Holds only what was typed, so a reload of the month keeps unsaved rows.
export const BonusFhrtCard = ({
  members,
  canEdit,
  isBusy,
  onSave,
}: {
  members: BonusMemberSheet[];
  canEdit: boolean;
  isBusy: boolean;
  onSave: (
    memberInputs: Record<string, BonusMemberInput>,
    onSaved: () => void,
  ) => void;
}) => {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const changedIds = Object.keys(drafts);
  const hasInvalid = changedIds.some(
    (memberId) =>
      !parseFhrtSeconds(drafts[memberId].mida).ok ||
      !parseFhrtSeconds(drafts[memberId].bloy).ok,
  );

  const change = (member: BonusMemberSheet, patch: Partial<Draft>) =>
    setDrafts((current) => ({
      ...current,
      [member.memberId]: {
        ...(current[member.memberId] ?? toDraft(member)),
        ...patch,
      },
    }));

  const save = () =>
    onSave(
      Object.fromEntries(
        changedIds.map((memberId) => [
          memberId,
          {
            midaSeconds: readSeconds(drafts[memberId].mida),
            bloySeconds: readSeconds(drafts[memberId].bloy),
            isPolicyViolation: drafts[memberId].isPolicyViolation,
          },
        ]),
      ),
      () => setDrafts({}),
    );

  const handlers = useRef({ change, save });

  handlers.current = { change, save };

  return (
    <BonusSection
      title={t('Monthly FHRT & Shopify policy')}
      hint={t(
        'Type 1m 7s, 1:07 or 67. Averages of 5 minutes or more lose the whole bonus; under 1 minute can enter the top 3.',
      )}
      actions={
        canEdit ? (
          <ShiftButton
            key="save"
            variant="primary"
            isDisabled={isBusy || changedIds.length === 0 || hasInvalid}
            onClick={() => handlers.current.save()}
          >
            {t('Save FHRT')}
          </ShiftButton>
        ) : null
      }
    >
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead>
            <tr>
              <th style={{ ...HEADER_CELL_STYLE, textAlign: 'left' }}>CS</th>
              <th style={{ ...HEADER_CELL_STYLE, textAlign: 'left' }}>
                FHRT MIDA
              </th>
              <th style={{ ...HEADER_CELL_STYLE, textAlign: 'left' }}>
                FHRT BLOY
              </th>
              <th style={HEADER_CELL_STYLE}>{t('Average')}</th>
              <th style={{ ...HEADER_CELL_STYLE, textAlign: 'left' }}>
                {t('Shopify policy violation')}
              </th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => {
              const draft = drafts[member.memberId] ?? toDraft(member);
              const average = computeAverageSeconds({
                midaSeconds: readSeconds(draft.mida),
                bloySeconds: readSeconds(draft.bloy),
              });
              const renderInput = (field: 'mida' | 'bloy', label: string) =>
                member.isBc ? (
                  <span key="bc" style={{ color: SHIFT_TOKENS.textTertiary }}>
                    {t('Not used for BC')}
                  </span>
                ) : canEdit ? (
                  <ShiftTextInput
                    key="input"
                    ariaLabel={`${label} ${member.memberName ?? ''}`}
                    placeholder="1m 7s"
                    width={110}
                    value={draft[field]}
                    isInvalid={!parseFhrtSeconds(draft[field]).ok}
                    onChange={(value) =>
                      handlers.current.change(member, { [field]: value })
                    }
                  />
                ) : (
                  <span key="value">{draft[field] || '—'}</span>
                );

              return (
                <tr key={member.memberId}>
                  <td
                    style={{
                      ...BODY_CELL_STYLE,
                      fontWeight: 500,
                      textAlign: 'left',
                    }}
                  >
                    {member.memberName ?? '—'}
                  </td>
                  <td style={{ ...BODY_CELL_STYLE, textAlign: 'left' }}>
                    {renderInput('mida', 'FHRT MIDA')}
                  </td>
                  <td style={{ ...BODY_CELL_STYLE, textAlign: 'left' }}>
                    {renderInput('bloy', 'FHRT BLOY')}
                  </td>
                  <td style={{ ...BODY_CELL_STYLE, fontWeight: 600 }}>
                    {average === null ? '—' : formatFhrtSeconds(average)}
                  </td>
                  <td style={{ ...BODY_CELL_STYLE, textAlign: 'left' }}>
                    <div
                      style={{ alignItems: 'center', display: 'flex', gap: 6 }}
                    >
                      <ShiftCheckbox
                        ariaLabel={t('Policy violation of {name}', {
                          name: member.memberName ?? '—',
                        })}
                        isDisabled={!canEdit}
                        checked={draft.isPolicyViolation}
                        onChange={(isPolicyViolation) =>
                          handlers.current.change(member, { isPolicyViolation })
                        }
                      />
                      {draft.isPolicyViolation ? (
                        <span
                          key="note"
                          style={{ color: SHIFT_TOKENS.redText }}
                        >
                          {t('loses the whole bonus')}
                        </span>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </BonusSection>
  );
};
