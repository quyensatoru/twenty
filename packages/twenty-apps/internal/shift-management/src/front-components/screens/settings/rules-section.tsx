import { type ReactNode } from 'react';
import { t } from 'twenty-sdk/front-component';

import { type FormMessage } from '../../../types/form-message';
import { type SettingsTemplate } from '../../../types/settings-overview';
import { ShiftButton } from '../../components/shift-button';
import { ShiftTag } from '../../components/shift-tag';
import { ShiftTextInput } from '../../components/shift-text-input';
import { ShiftToggle } from '../../components/shift-toggle';
import { SHIFT_TOKENS } from '../../components/shift-tokens';
import { SettingsCard, SettingsSection } from './settings-layout';
import { type RuleKey, type RulesForm } from './utils/rules-form.util';
import {
  countWeeklyWeekendShifts,
  formatShortWindow,
  listExtraNightTemplates,
} from './utils/template-table.util';

type RulesSectionProps = {
  templates: SettingsTemplate[];
  form: RulesForm;
  errors: Partial<Record<RuleKey, FormMessage>>;
  isChanged: boolean;
  isSaving: boolean;
  canEdit: boolean;
  readMemberName: (memberId: string) => string;
  onChange: (key: RuleKey, value: string) => void;
  onFlip: (key: RuleKey) => void;
  onCancel: () => void;
  onSave: () => void;
  onEditTemplate: (templateId: string) => void;
};

type RuleRowProps = {
  label: string;
  hint?: string;
  errors?: (FormMessage | undefined)[];
  isLast?: boolean;
  children: ReactNode;
};

const RuleRow = ({
  label,
  hint,
  errors = [],
  isLast = false,
  children,
}: RuleRowProps) => {
  const shownErrors = errors.filter(
    (error): error is FormMessage => error !== undefined,
  );

  return (
    <div
      style={{
        alignItems: 'center',
        borderBottom: isLast ? 'none' : `1px solid ${SHIFT_TOKENS.borderLight}`,
        display: 'flex',
        flexWrap: 'wrap',
        gap: 16,
        padding: '12px 16px',
      }}
    >
      <div
        style={{
          display: 'flex',
          flex: '1 1 320px',
          flexDirection: 'column',
          gap: 2,
        }}
      >
        <span style={{ fontWeight: 500 }}>{label}</span>
        {hint === undefined ? null : (
          <span style={{ color: SHIFT_TOKENS.textSecondary, fontSize: 12 }}>
            {hint}
          </span>
        )}
      </div>
      <div
        style={{
          alignItems: 'flex-end',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}
      >
        <div style={{ alignItems: 'center', display: 'flex', gap: 8 }}>
          {children}
        </div>
        {shownErrors.map((error, index) => (
          <span
            key={`${index}-${error.message}`}
            role="alert"
            style={{ color: SHIFT_TOKENS.textDanger, fontSize: 12 }}
          >
            {t(error.message, error.values)}
          </span>
        ))}
      </div>
    </div>
  );
};

// What a Manager sees in place of an input: the same box, no control.
const RuleValue = ({ text, width }: { text: string; width: number }) => (
  <span
    style={{
      alignItems: 'center',
      background: SHIFT_TOKENS.backgroundSecondary,
      border: `1px solid ${SHIFT_TOKENS.border}`,
      borderRadius: SHIFT_TOKENS.radiusSmall,
      boxSizing: 'border-box',
      color: SHIFT_TOKENS.textPrimary,
      display: 'inline-flex',
      height: 32,
      minWidth: width,
      padding: '0 10px',
    }}
  >
    {text}
  </span>
);

const PREFIX_STYLE = {
  color: SHIFT_TOKENS.textSecondary,
  whiteSpace: 'nowrap',
} as const;

export const RulesSection = ({
  templates,
  form,
  errors,
  isChanged,
  isSaving,
  canEdit,
  readMemberName,
  onChange,
  onFlip,
  onCancel,
  onSave,
  onEditTemplate,
}: RulesSectionProps) => {
  const hoursUnit = t('hours');
  const minutesUnit = t('minutes');
  const shiftsUnit = t('shifts');

  const renderNumber = (
    key: RuleKey,
    label: string,
    unit: string,
    width = 120,
  ) =>
    canEdit ? (
      <ShiftTextInput
        key={`input-${key}`}
        ariaLabel={label}
        value={String(form[key])}
        width={width}
        isInvalid={errors[key] !== undefined}
        suffix={unit === '' ? undefined : unit}
        onChange={(value) => onChange(key, value)}
      />
    ) : (
      <RuleValue
        key={`value-${key}`}
        text={`${form[key]} ${unit}`.trim()}
        width={width}
      />
    );

  const renderTime = (key: RuleKey, label: string, dayLabel: string) => (
    <>
      <span style={PREFIX_STYLE}>{dayLabel} ·</span>
      {canEdit ? (
        <ShiftTextInput
          key={`input-${key}`}
          ariaLabel={label}
          value={String(form[key])}
          width={96}
          placeholder="HH:mm"
          isInvalid={errors[key] !== undefined}
          onChange={(value) => onChange(key, value)}
        />
      ) : (
        <RuleValue key={`value-${key}`} text={String(form[key])} width={96} />
      )}
    </>
  );

  const renderSwitch = (key: RuleKey, label: string) =>
    canEdit ? (
      <ShiftToggle
        key={`toggle-${key}`}
        ariaLabel={label}
        isOn={form[key] === true}
        onToggle={() => onFlip(key)}
      />
    ) : (
      <ShiftTag
        key={`tag-${key}`}
        label={form[key] === true ? t('On') : t('Off')}
        tone={form[key] === true ? 'green' : 'gray'}
      />
    );

  const numberRow = (
    key: RuleKey,
    label: string,
    unit: string,
    hint?: string,
  ) => (
    <RuleRow key={key} label={label} hint={hint} errors={[errors[key]]}>
      {renderNumber(key, label, unit)}
    </RuleRow>
  );

  const switchRow = (
    key: RuleKey,
    label: string,
    hint: string,
    isLast = false,
  ) => (
    <RuleRow key={key} label={label} hint={hint} isLast={isLast}>
      {renderSwitch(key, label)}
    </RuleRow>
  );

  const extraNightRows = listExtraNightTemplates(templates).map((template) => {
    const label = t('Extra night shift {window} (Mon–Fri)', {
      window: formatShortWindow(template),
    });
    const names =
      template.allowedMemberIds.length === 0
        ? t('Everyone')
        : template.allowedMemberIds.map(readMemberName).join(', ');

    return (
      <RuleRow
        key={`extra-night-${template.id}`}
        label={label}
        hint={t(
          'The registration row only shows for the chosen members; hours per night between the minimum and the maximum',
        )}
      >
        <RuleValue
          text={t('{members} · {minimum}h – {maximum}h / night', {
            members: names,
            minimum: template.minHours ?? 0,
            maximum: template.maxHours ?? 0,
          })}
          width={240}
        />
        {canEdit ? (
          <ShiftButton
            key="edit-template"
            variant="ghost"
            onClick={() => onEditTemplate(template.id)}
          >
            {t('Edit template')}
          </ShiftButton>
        ) : null}
      </RuleRow>
    );
  });

  const weekendLabel = t('Weekend shifts per CS');

  return (
    <SettingsSection title={t('Registration & attendance rules')}>
      <SettingsCard>
        {numberRow(
          'minWeeklyHours',
          t('Minimum hours per week'),
          hoursUnit,
          t(
            'Below this, the registration form turns red and cannot be submitted',
          ),
        )}
        {numberRow('minWeekdayShifts', t('Minimum Mon–Fri shifts'), shiftsUnit)}
        <RuleRow
          key="weekend"
          label={weekendLabel}
          hint={t('The whole team covers all {count} Sat–Sun shifts', {
            count: countWeeklyWeekendShifts(templates),
          })}
          errors={[errors.weekendShiftsMin, errors.weekendShiftsMax]}
        >
          {renderNumber(
            'weekendShiftsMin',
            t('Minimum weekend shifts'),
            '',
            64,
          )}
          <span style={PREFIX_STYLE}>–</span>
          {renderNumber(
            'weekendShiftsMax',
            t('Maximum weekend shifts'),
            shiftsUnit,
            96,
          )}
        </RuleRow>
        <RuleRow
          key="registrationDeadlineTime"
          label={t('Deadline to register for next week')}
          hint={t(
            'After the deadline, a CS can only change shifts through a swap request',
          )}
          errors={[errors.registrationDeadlineTime]}
        >
          {renderTime(
            'registrationDeadlineTime',
            t('Deadline to register for next week'),
            t('Sunday'),
          )}
        </RuleRow>
        <RuleRow
          key="registrationReminderTime"
          label={t('Remind CS who have not submitted')}
          errors={[errors.registrationReminderTime]}
        >
          {renderTime(
            'registrationReminderTime',
            t('Remind CS who have not submitted'),
            t('Sunday'),
          )}
        </RuleRow>
        <RuleRow
          key="weeklyReportTime"
          label={t('Send the weekly report to managers')}
          errors={[errors.weeklyReportTime]}
        >
          {renderTime(
            'weeklyReportTime',
            t('Send the weekly report to managers'),
            t('Monday'),
          )}
        </RuleRow>
        {numberRow(
          'checkInOpensBeforeMinutes',
          t('Open the check-in button before the shift'),
          minutesUnit,
        )}
        {numberRow('lateAfterMinutes', t('Count as late after'), minutesUnit)}
        {numberRow(
          'noCheckInAlertMinutes',
          t('Alert managers when there is no check-in after'),
          minutesUnit,
          t('Sent on Mattermost to the manager and the CS'),
        )}
        {numberRow(
          'endReminderBeforeMinutes',
          t('Remind to check out before the shift ends'),
          minutesUnit,
        )}
        {numberRow(
          'secondCheckOutReminderMinutes',
          t('Remind again when still not checked out after the shift ends by'),
          minutesUnit,
        )}
        {numberRow(
          'autoCloseAfterMinutes',
          t('Auto-close the shift when not checked out after'),
          minutesUnit,
          t(
            'The shift is marked Forgot check-out, working hours = 0 until a missed-punch request is approved',
          ),
        )}
        {numberRow(
          'earlyCheckOutToleranceMinutes',
          t('Early check-out allowed by up to'),
          minutesUnit,
          t(
            'Checking out earlier than this counts working hours only up to the check-out',
          ),
        )}
        {extraNightRows}
        {switchRow(
          'notifyManagerOnCancel',
          t('Notify managers when a registered shift is cancelled'),
          t(
            'Dropping or shortening a saved shift without a request (weekend shift, extra night shift, taken-over segment): notify at once on the CRM bell and Mattermost',
          ),
        )}
        {numberRow(
          'lateCancelHours',
          t(
            'Count as a late cancel when cancelled less than this before the shift',
          ),
          hoursUnit,
          t(
            'Late cancel: shown in red, also sent to the CTV group to take over, counted in the monthly summary. Only the cancelled hours are lost, no extra penalty',
          ),
        )}
        <RuleRow
          key="takeoverMinHours"
          label={t('A substitute may work part of a shift')}
          hint={t(
            'The substitute picks one continuous block; the rest stays open for others to claim',
          )}
          errors={[errors.takeoverMinHours]}
        >
          <span style={PREFIX_STYLE}>{t('At least')}</span>
          {renderNumber(
            'takeoverMinHours',
            t('A substitute may work part of a shift'),
            hoursUnit,
            96,
          )}
          <span style={PREFIX_STYLE}>{t('· up to the whole shift')}</span>
        </RuleRow>
        {numberRow(
          'uncoveredDeadlineHours',
          t(
            'Turn a shift nobody covers into Empty when less than this before it starts',
          ),
          hoursUnit,
          t('Managers are told so they can assign someone'),
        )}
        {numberRow(
          'slowReplyMinutes',
          t('Slow reply when the customer waits more than'),
          minutesUnit,
          t(
            'Counted on customer messages sent during shift hours, attributed to the CS of the shift',
          ),
        )}
        {numberRow(
          'verySlowReplyMinutes',
          t(
            'Very slow reply (counts as not on duty) when the customer waits more than',
          ),
          minutesUnit,
          t(
            'At this threshold a Mattermost alert goes at once to the CS of the shift and the managers',
          ),
        )}
        {switchRow(
          'autoApproveValidClaims',
          t('Auto-approve when a CS claims an empty shift'),
          t('Only when no rule is broken; otherwise it goes to Requests'),
        )}
        {switchRow(
          'requireCrispNoteOnCheckOut',
          t('Require confirming open conversations were noted at check-out'),
          t(
            'Shows the Chatwoot conversations of the CS still open during the shift',
          ),
          true,
        )}
      </SettingsCard>
      {canEdit ? (
        <div
          key="rules-footer"
          style={{
            alignItems: 'center',
            borderTop: `1px solid ${SHIFT_TOKENS.border}`,
            display: 'flex',
            gap: 8,
            justifyContent: 'flex-end',
            marginTop: 6,
            paddingTop: 16,
          }}
        >
          {isChanged ? (
            <span
              key="unsaved"
              style={{
                color: SHIFT_TOKENS.textSecondary,
                flex: 1,
                fontSize: 12,
              }}
            >
              {t('You have unsaved changes.')}
            </span>
          ) : null}
          <ShiftButton isDisabled={!isChanged || isSaving} onClick={onCancel}>
            {t('Cancel')}
          </ShiftButton>
          <ShiftButton
            variant="primary"
            isDisabled={!isChanged || isSaving}
            onClick={onSave}
          >
            {t('Save changes')}
          </ShiftButton>
        </div>
      ) : null}
    </SettingsSection>
  );
};
