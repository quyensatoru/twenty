import { useState } from 'react';
import { t, useLocale } from 'twenty-sdk/front-component';
import {
  IconCalendarDue,
  IconHistory,
  IconMailX,
  IconInbox,
  IconPhone,
} from 'twenty-ui/icon';

import {
  type ActivityEntry,
  type BdContact,
  getFollowUpDay,
} from '../../utils/bd-contact';
import { countDaysBetween, toCalendarDay } from '../../utils/calendar-day';
import { getTrailEntries } from '../../utils/contact-activity';
import {
  getNextStep,
  type NextStep,
  type NextStepKind,
} from '../../utils/contact-next-step';
import {
  getActivityDisplay,
  getContactFirstName,
} from '../utils/activity-display';
import { formatDay, formatInstantDay } from '../utils/format-date';
import { ActivityDot } from './activity-dot';
import {
  BD_TOKENS,
  ELLIPSIS_STYLE,
  readColorScale,
  spacing,
  THIN_SCROLLBAR_STYLE,
} from './bd-theme';

const RECENT_STEP_COUNT = 6;

const NEXT_STEP_ICONS: Record<NextStepKind, typeof IconPhone> = {
  ANSWER: IconInbox,
  FIX_EMAIL: IconMailX,
  CALL: IconPhone,
  FOLLOW_UP: IconCalendarDue,
  PLAN: IconCalendarDue,
};

export const getNextStepLabel = (kind: NextStepKind): string => {
  switch (kind) {
    case 'ANSWER':
      return t('Your turn to answer');
    case 'FIX_EMAIL':
      return t('Fix the email address');
    case 'CALL':
      return t('Next call');
    case 'FOLLOW_UP':
      return t('Follow up');
    case 'PLAN':
      return t('Plan the next step');
  }
};

const getDueLabel = (step: NextStep, locale: string): string => {
  if (step.dueDay === null) {
    return t('No date set');
  }

  const isNearby =
    Math.abs(countDaysBetween(toCalendarDay(new Date()), step.dueDay)) <= 1;
  const label = formatDay(step.dueDay, locale);
  // "Due today", but "Due Jan 5".
  const date = isNearby ? label.toLowerCase() : label;

  if (step.daysLate === 0) {
    return t('Due {date}', { date });
  }

  return step.daysLate === 1
    ? t('Due {date}, 1 day late', { date })
    : t('Due {date}, {count} days late', { date, count: step.daysLate });
};

type ContactTrailProps = { contact: BdContact; entries: ActivityEntry[] };

export const ContactTrail = ({ contact, entries }: ContactTrailProps) => {
  const locale = useLocale();
  const [isExpanded, setIsExpanded] = useState(false);
  const now = new Date();
  const steps = getTrailEntries(entries, now);
  const nextStep = getNextStep(contact, entries, now);
  const hiddenCount = isExpanded
    ? 0
    : Math.max(0, steps.length - RECENT_STEP_COUNT);
  const contactName = getContactFirstName(contact);
  const isUrgent =
    nextStep !== null &&
    (nextStep.kind === 'ANSWER' ||
      nextStep.kind === 'FIX_EMAIL' ||
      nextStep.daysLate > 0);
  const shownSteps = steps.slice(hiddenCount).map((entry, index) => {
    const display = getActivityDisplay(entry, contactName);

    return {
      key: entry.id,
      Icon: display.Icon,
      color: display.color,
      title: display.shortTitle,
      detail: entry.at === null ? '' : formatInstantDay(entry.at, locale),
      tooltip: entry.type === 'message' ? entry.subject : entry.summary,
      isLast: index === steps.length - hiddenCount - 1 && nextStep === null,
    };
  });

  if (shownSteps.length === 0 && nextStep === null) {
    return null;
  }

  return (
    <div
      style={{
        border: `1px solid ${BD_TOKENS.border}`,
        borderRadius: BD_TOKENS.radius,
        // Reversed, so a trail wider than the page opens on its newest step.
        display: 'flex',
        flexDirection: 'row-reverse',
        flexShrink: 0,
        margin: `0 ${spacing(6)}`,
        overflowX: 'auto',
        ...THIN_SCROLLBAR_STYLE,
      }}
    >
      {nextStep !== null && (
        <TrailStep
          Icon={NEXT_STEP_ICONS[nextStep.kind]}
          color={isUrgent ? 'red' : 'blue'}
          title={getNextStepLabel(nextStep.kind)}
          detail={getDueLabel(
            nextStep.kind === 'CALL'
              ? nextStep
              : { ...nextStep, dueDay: getFollowUpDay(contact) },
            locale,
          )}
          isPending
          isUrgent={isUrgent}
          isLast
        />
      )}
      {[...shownSteps].reverse().map(({ key, ...step }) => (
        <TrailStep key={key} {...step} />
      ))}
      {hiddenCount > 0 && (
        <TrailStep
          Icon={IconHistory}
          color="gray"
          title={t('{count} earlier', { count: hiddenCount })}
          detail={t('Show all')}
          onClick={() => setIsExpanded(true)}
        />
      )}
    </div>
  );
};

type TrailStepProps = {
  Icon: typeof IconPhone;
  color: string;
  title: string;
  detail: string;
  tooltip?: string;
  isPending?: boolean;
  isUrgent?: boolean;
  isLast?: boolean;
  onClick?: () => void;
};

const TrailStep = ({
  Icon,
  color,
  title,
  detail,
  tooltip,
  isPending = false,
  isUrgent = false,
  isLast = false,
  onClick,
}: TrailStepProps) => {
  const content = (
    <>
      <span
        style={{
          alignItems: 'center',
          display: 'flex',
          gap: spacing(1.5),
          marginBottom: spacing(2),
          width: '100%',
        }}
      >
        <ActivityDot Icon={Icon} color={color} isPending={isPending} />
        {!isLast && (
          <span
            aria-hidden="true"
            style={{
              background: BD_TOKENS.borderStrong,
              flex: 1,
              height: 1,
              marginRight: -12,
            }}
          />
        )}
      </span>
      <span
        style={{
          ...ELLIPSIS_STYLE,
          display: 'block',
          fontWeight: BD_TOKENS.fontWeightMedium,
        }}
      >
        {title}
      </span>
      <span
        style={{
          ...ELLIPSIS_STYLE,
          color: isUrgent ? BD_TOKENS.danger : BD_TOKENS.textTertiary,
          display: 'block',
          fontWeight: isUrgent ? BD_TOKENS.fontWeightMedium : undefined,
        }}
      >
        {detail}
      </span>
    </>
  );
  const style = {
    background: isUrgent ? readColorScale('red').soft : 'transparent',
    border: 'none',
    boxSizing: 'border-box',
    color: BD_TOKENS.textPrimary,
    flex: isPending ? '1 0 176px' : '1 0 116px',
    fontFamily: BD_TOKENS.fontFamily,
    fontSize: BD_TOKENS.fontSizeMd,
    minWidth: 0,
    overflow: 'hidden',
    padding: spacing(3),
    textAlign: 'left',
  } as const;

  return onClick === undefined ? (
    <div title={tooltip} style={style}>
      {content}
    </div>
  ) : (
    <button
      type="button"
      onClick={onClick}
      style={{ ...style, cursor: 'pointer' }}
    >
      {content}
    </button>
  );
};
