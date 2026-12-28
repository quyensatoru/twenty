import { type SubscriptionEventType } from '../types/bc-records';

// Automated task titles read "EVENT - APP - PLAN": the client is already on
// the task, and its name is usually just the shop domain.
const joinTitle = (parts: (string | null)[]): string =>
  parts.filter((part): part is string => part !== null && part.length > 0).join(' - ');

export const NO_REPLY_TASK_TITLE = 'NO REPLY - FOLLOW UP';

export const NEW_VIP_TASK_TITLE = 'NEW VIP - ONBOARDING';

export const buildLifecycleTaskTitle = ({
  eventType,
  appName,
  oldPlan,
  newPlan,
}: {
  eventType: SubscriptionEventType;
  appName: string | null;
  oldPlan: string | null;
  newPlan: string | null;
}): string => {
  const plan =
    eventType === 'DOWNGRADE'
      ? oldPlan === null && newPlan === null
        ? null
        : `${oldPlan ?? '—'} → ${newPlan ?? '—'}`
      : (oldPlan ?? newPlan);

  return joinTitle([eventType, appName, plan]);
};

export const buildLowReviewTaskTitle = ({
  appName,
  rating,
}: {
  appName: string | null;
  rating: number;
}): string => joinTitle(['LOW REVIEW', appName, `${rating}★`]);
