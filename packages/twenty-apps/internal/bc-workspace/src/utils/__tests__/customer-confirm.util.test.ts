import { describe, expect, it } from 'vitest';

import {
  buildConfirmPickerContent,
  decidePromptEligibility,
  isConfirmPicker,
  readConfirmPickerAnswer,
  readConfirmPickerIssueId,
} from '../customer-confirm.util';

const NOW = Date.parse('2026-11-30T10:00:00.000Z');

const eligible = {
  isEnabled: true,
  isCrispConfigured: true,
  alreadyAsked: false,
  messageSentAt: '2026-11-30T09:50:00.000Z',
  maxAgeMinutes: 30,
  hasLaterOperatorMessage: false,
  lastPromptAt: null,
  cooldownHours: 6,
  now: NOW,
};

describe('confirm picker content', () => {
  it('round-trips the issue id and reads the selected answer', () => {
    const content = buildConfirmPickerContent('issue-1');

    expect(readConfirmPickerIssueId(content)).toBe('issue-1');
    expect(isConfirmPicker('picker', content)).toBe(true);
    expect(readConfirmPickerAnswer(content)).toBeNull();

    const confirmed = {
      ...content,
      choices: content.choices.map((choice) => ({ ...choice, selected: choice.value === 'confirm' })),
    };
    const declined = {
      ...content,
      choices: content.choices.map((choice) => ({ ...choice, selected: choice.value === 'decline' })),
    };

    expect(readConfirmPickerAnswer(confirmed)).toBe('CONFIRMED');
    expect(readConfirmPickerAnswer(declined)).toBe('DECLINED');
  });

  it('ignores pickers it did not send', () => {
    expect(isConfirmPicker('picker', { id: 'survey-1', choices: [] })).toBe(false);
    expect(isConfirmPicker('text', buildConfirmPickerContent('issue-1'))).toBe(false);
    expect(readConfirmPickerIssueId(null)).toBeNull();
  });
});

describe('decidePromptEligibility', () => {
  it('sends for a fresh message in a quiet conversation', () => {
    expect(decidePromptEligibility(eligible)).toEqual({ shouldSend: true });
  });

  it.each([
    [{ isEnabled: false }, 'disabled'],
    [{ isCrispConfigured: false }, 'crisp-not-configured'],
    [{ alreadyAsked: true }, 'already-asked'],
    [{ messageSentAt: '2026-11-30T09:29:00.000Z' }, 'message-too-old'],
    [{ messageSentAt: null }, 'message-too-old'],
    [{ hasLaterOperatorMessage: true }, 'already-answered-in-chat'],
    [{ lastPromptAt: '2026-11-30T05:00:00.000Z' }, 'cooldown'],
  ])('skips when %o', (override, reason) => {
    expect(decidePromptEligibility({ ...eligible, ...override })).toEqual({ shouldSend: false, reason });
  });

  it('sends again once the cooldown is over', () => {
    expect(
      decidePromptEligibility({ ...eligible, lastPromptAt: '2026-11-30T03:59:00.000Z' }),
    ).toEqual({ shouldSend: true });
  });
});
