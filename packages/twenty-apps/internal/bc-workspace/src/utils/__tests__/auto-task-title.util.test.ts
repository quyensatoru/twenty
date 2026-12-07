import { describe, expect, it } from 'vitest';

import {
  buildLifecycleTaskTitle,
  buildLowReviewTaskTitle,
} from '../auto-task-title.util';

describe('buildLifecycleTaskTitle', () => {
  it('names the event, app and the plan the client left', () => {
    expect(
      buildLifecycleTaskTitle({
        eventType: 'UNINSTALL',
        appName: 'FRAUD',
        oldPlan: 'PRO',
        newPlan: null,
      }),
    ).toBe('UNINSTALL - FRAUD - PRO');
    expect(
      buildLifecycleTaskTitle({
        eventType: 'CANCEL',
        appName: 'MIDA',
        oldPlan: null,
        newPlan: 'FREE',
      }),
    ).toBe('CANCEL - MIDA - FREE');
  });

  it('shows both plans of a downgrade', () => {
    expect(
      buildLifecycleTaskTitle({
        eventType: 'DOWNGRADE',
        appName: 'BLOY',
        oldPlan: 'ADVANCED',
        newPlan: 'BASIC',
      }),
    ).toBe('DOWNGRADE - BLOY - ADVANCED → BASIC');
  });

  it('drops parts it does not know', () => {
    expect(
      buildLifecycleTaskTitle({
        eventType: 'UNINSTALL',
        appName: null,
        oldPlan: null,
        newPlan: null,
      }),
    ).toBe('UNINSTALL');
  });
});

describe('buildLowReviewTaskTitle', () => {
  it('names the app and the rating', () => {
    expect(buildLowReviewTaskTitle({ appName: 'FRAUD', rating: 1 })).toBe('LOW REVIEW - FRAUD - 1★');
  });
});
