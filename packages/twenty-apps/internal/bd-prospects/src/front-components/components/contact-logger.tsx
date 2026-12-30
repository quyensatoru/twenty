import { useState } from 'react';
import { t, useLocale } from 'twenty-sdk/front-component';
import {
  IconArrowRight,
  IconBrandLinkedin,
  IconCalendar,
  IconCalendarDue,
  IconNotes,
  IconPhone,
} from 'twenty-ui/icon';

import {
  CALL_STATUS_OPTIONS,
  type CallStatus,
} from '../../constants/call-options';
import { type OutreachKind } from '../../constants/outreach-options';
import { type BdContact, getLeadDeal } from '../../utils/bd-contact';
import {
  type CalendarDay,
  fromCalendarDay,
  toCalendarDay,
} from '../../utils/calendar-day';
import { createRecordId } from '../../utils/create-record-id';
import {
  type FollowUpChange,
  type LogDraft,
  saveLog,
} from '../../utils/save-contact-changes';
import { useSave } from '../hooks/use-save';
import { createBdClient } from '../utils/bd-client';
import { formatDay, formatInstant } from '../utils/format-date';
import { BdButton } from './bd-button';
import { BdDatePicker } from './bd-date-picker';
import { BdMenu } from './bd-menu';
import { BdTextField } from './bd-text-field';
import { BD_TOKENS, spacing } from './bd-theme';

export type LogType = LogDraft['type'];

const LOG_TABS = [
  { type: 'call', label: 'Call', Icon: IconPhone },
  { type: 'message', label: 'LinkedIn', Icon: IconBrandLinkedin },
  { type: 'note', label: 'Note', Icon: IconNotes },
] as const;

const LINKEDIN_KIND_OPTIONS: {
  value: OutreachKind;
  label: string;
  color: string;
}[] = [
  { value: 'FIRST_CONTACT', label: 'First contact', color: 'blue' },
  { value: 'FOLLOW_UP', label: 'Follow-up', color: 'turquoise' },
  { value: 'REPLY', label: 'They replied', color: 'green' },
  { value: 'OUR_ANSWER', label: 'Our answer', color: 'purple' },
];

const PLACEHOLDERS: Record<LogType, string> = {
  call: 'What did you agree on?',
  message: 'What did you send or hear on LinkedIn?',
  note: 'Write a note',
};

const SAVE_LABELS: Record<LogType, string> = {
  call: 'Log call',
  message: 'Log LinkedIn',
  note: 'Add note',
};

const SAVED_MESSAGES: Record<LogType, string> = {
  call: 'Call logged',
  message: 'LinkedIn message logged',
  note: 'Note added',
};

const pad = (value: number) => String(value).padStart(2, '0');

const getNow = () => {
  const now = new Date();

  return {
    day: toCalendarDay(now),
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
  };
};

export const toInstant = (day: CalendarDay, time: string): string => {
  const date = fromCalendarDay(day);
  const [hours, minutes] = time.split(':').map(Number);

  date.setHours(hours || 0, minutes || 0, 0, 0);

  return date.toISOString();
};

type ContactLoggerProps = {
  contact: BdContact;
  ownerId: string | null;
  type: LogType;
  onTypeChange: (type: LogType) => void;
  onSaved: () => void;
  focusRequest?: number;
};

export const ContactLogger = ({
  contact,
  ownerId,
  type,
  onTypeChange,
  onSaved,
  focusRequest = 0,
}: ContactLoggerProps) => {
  const locale = useLocale();
  const { isSaving, save } = useSave();
  const [text, setText] = useState('');
  const [nextStep, setNextStep] = useState<string | null>(null);
  const [callStatus, setCallStatus] = useState<CallStatus>('HELD');
  const [linkedinKind, setLinkedinKind] =
    useState<OutreachKind>('FIRST_CONTACT');
  const [moment, setMoment] = useState(getNow);
  const [isMomentChosen, setIsMomentChosen] = useState(false);
  const [followUp, setFollowUp] = useState<FollowUpChange>(undefined);
  const [hasTextError, setHasTextError] = useState(false);

  // A planned call needs no summary yet; everything else is empty without one.
  const isTextRequired = type !== 'call' || callStatus === 'HELD';
  const canSetFollowUp =
    contact.type === 'partner' || getLeadDeal(contact.deals) !== null;
  const status = CALL_STATUS_OPTIONS.find(({ value }) => value === callStatus);
  const kind = LINKEDIN_KIND_OPTIONS.find(
    ({ value }) => value === linkedinKind,
  );

  const buildDraft = (): LogDraft => {
    // Left alone, the time is when the entry is saved, not when the page opened.
    const { day, time } = isMomentChosen ? moment : getNow();

    if (type === 'call') {
      return {
        type,
        text,
        nextStep: nextStep ?? '',
        status: callStatus,
        at: toInstant(day, time),
      };
    }

    return type === 'message'
      ? { type, text, kind: linkedinKind, at: toInstant(day, time) }
      : { type, text };
  };

  const handleSave = async () => {
    if (isTextRequired && text.trim() === '') {
      setHasTextError(true);

      return;
    }

    const isSaved = await save(
      () =>
        saveLog({
          client: createBdClient(),
          contact,
          draft: buildDraft(),
          followUp,
          recordId: createRecordId(),
          ownerId,
          now: new Date(),
        }),
      t(SAVED_MESSAGES[type]),
    );

    if (isSaved) {
      setText('');
      setNextStep(null);
      setFollowUp(undefined);
      setIsMomentChosen(false);
      setMoment(getNow());
      onSaved();
    }
  };

  return (
    <section
      aria-label={t('Log an activity')}
      style={{
        border: `1px solid ${hasTextError ? BD_TOKENS.danger : BD_TOKENS.border}`,
        borderRadius: BD_TOKENS.radius,
        marginBottom: spacing(5),
      }}
    >
      <div
        role="tablist"
        style={{
          borderBottom: `1px solid ${BD_TOKENS.borderLight}`,
          display: 'flex',
          padding: `0 ${spacing(2)}`,
        }}
      >
        {LOG_TABS.map((tab) => {
          const isSelected = tab.type === type;

          return (
            <button
              key={tab.type}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => {
                onTypeChange(tab.type);
                setHasTextError(false);
              }}
              style={{
                alignItems: 'center',
                background: 'none',
                border: 'none',
                borderBottom: `1px solid ${isSelected ? BD_TOKENS.textPrimary : 'transparent'}`,
                color: isSelected
                  ? BD_TOKENS.textPrimary
                  : BD_TOKENS.textTertiary,
                cursor: 'pointer',
                display: 'flex',
                fontFamily: BD_TOKENS.fontFamily,
                fontSize: BD_TOKENS.fontSizeMd,
                fontWeight: BD_TOKENS.fontWeightMedium,
                gap: spacing(1),
                height: 36,
                marginBottom: -1,
                padding: `0 ${spacing(2)}`,
              }}
            >
              <tab.Icon size={14} />
              {t(tab.label)}
            </button>
          );
        })}
      </div>
      <BdTextField
        key={type}
        isBare
        isMultiline
        value={text}
        ariaLabel={t(PLACEHOLDERS[type])}
        placeholder={t(PLACEHOLDERS[type])}
        hasError={hasTextError}
        focusRequest={focusRequest}
        onChange={(nextText) => {
          setText(nextText);
          setHasTextError(false);
        }}
      />
      {hasTextError && (
        <span
          role="alert"
          style={{
            color: BD_TOKENS.danger,
            display: 'block',
            fontSize: BD_TOKENS.fontSizeSm,
            padding: `0 ${spacing(3)} ${spacing(2)}`,
          }}
        >
          {t('Write a line first')}
        </span>
      )}
      {type === 'call' && nextStep !== null && (
        <div style={{ padding: `0 ${spacing(2)} ${spacing(2)}` }}>
          <BdTextField
            shouldAutoFocus
            value={nextStep}
            ariaLabel={t('Next step')}
            placeholder={t('Next step')}
            startElement={<IconArrowRight size={14} />}
            onChange={setNextStep}
            onEscape={() => setNextStep(null)}
          />
        </div>
      )}
      <div
        style={{
          alignItems: 'center',
          display: 'flex',
          flexWrap: 'wrap',
          gap: spacing(2),
          padding: `0 ${spacing(2)} ${spacing(2)}`,
        }}
      >
        {type === 'call' && (
          <BdMenu
            variant="chip"
            menuWidth={180}
            ariaLabel={t('Call status')}
            value={callStatus}
            options={CALL_STATUS_OPTIONS.map((option) => ({
              value: option.value,
              label: t(option.label),
              color: option.color,
            }))}
            onSelect={(value) => {
              setCallStatus(value as CallStatus);
              setHasTextError(false);
            }}
          >
            {t(status?.label ?? '')}
          </BdMenu>
        )}
        {type === 'message' && (
          <BdMenu
            variant="chip"
            menuWidth={180}
            ariaLabel={t('Message type')}
            value={linkedinKind}
            options={LINKEDIN_KIND_OPTIONS.map((option) => ({
              value: option.value,
              label: t(option.label),
              color: option.color,
            }))}
            onSelect={(value) => setLinkedinKind(value as OutreachKind)}
          >
            {t(kind?.label ?? '')}
          </BdMenu>
        )}
        {type !== 'note' && (
          <BdDatePicker
            day={moment.day}
            time={moment.time}
            isPast
            onChange={(day) => {
              setMoment((current) => ({ ...current, day: day ?? current.day }));
              setIsMomentChosen(true);
            }}
            onTimeChange={(time) => {
              setMoment((current) => ({ ...current, time }));
              setIsMomentChosen(true);
            }}
            renderTrigger={({ toggle }) => (
              <BdButton
                variant="outline"
                color="neutral"
                size="sm"
                title={t('Date and time')}
                startIcon={<IconCalendar size={14} />}
                onClick={toggle}
              >
                {isMomentChosen
                  ? formatInstant(toInstant(moment.day, moment.time), locale)
                  : t('Now')}
              </BdButton>
            )}
          />
        )}
        {type === 'call' && nextStep === null && (
          <BdButton
            variant="outline"
            color="neutral"
            size="sm"
            startIcon={<IconArrowRight size={14} />}
            onClick={() => setNextStep('')}
          >
            {t('Next step')}
          </BdButton>
        )}
        {canSetFollowUp && (
          <BdDatePicker
            day={followUp ?? null}
            canClear
            onChange={(day) => setFollowUp(day ?? undefined)}
            renderTrigger={({ toggle }) => (
              <BdButton
                variant="outline"
                color="neutral"
                size="sm"
                startIcon={<IconCalendarDue size={14} />}
                onClick={toggle}
              >
                {typeof followUp === 'string'
                  ? t('Follow up {date}', {
                      date: formatDay(followUp, locale),
                    })
                  : t('Follow-up date')}
              </BdButton>
            )}
          />
        )}
        <span style={{ marginLeft: 'auto' }}>
          <BdButton
            variant="solid"
            color="accent"
            size="sm"
            loading={isSaving}
            disabled={isSaving}
            onClick={() => void handleSave()}
          >
            {t(SAVE_LABELS[type])}
          </BdButton>
        </span>
      </div>
    </section>
  );
};
