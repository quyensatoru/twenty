import { describe, expect, it } from 'vitest';

import {
  buildDecisionQuestions,
  decideFromDecisionAnswers,
  isDecisionModel,
  OTHER_OPTION,
} from '../automation-decision.util';

const openIssue = {
  id: 'issue-1',
  title: 'Points not awarded',
  classification: 'Points',
  appNames: ['BLOY'],
};

describe('buildDecisionQuestions', () => {
  it('asks only the two yes/no questions when there is nothing to match', () => {
    expect(Object.keys(buildDecisionQuestions({ openIssues: [], appNames: [] }))).toEqual([
      'needs_bc',
      'is_how_to',
    ]);
  });

  it('offers each open issue and each app with an other option', () => {
    const questions = buildDecisionQuestions({ openIssues: [openIssue], appNames: ['BLOY', ' MIDA '] });

    expect(questions.same_issue).toMatchObject({
      type: 'choice',
      criteria: { 'issue-1': 'Points not awarded | Points | BLOY', [OTHER_OPTION]: expect.any(String) },
    });
    expect(Object.keys((questions.app as { criteria: Record<string, string> }).criteria)).toEqual([
      'BLOY',
      'MIDA',
      OTHER_OPTION,
    ]);
  });
});

describe('decideFromDecisionAnswers', () => {
  const decide = (answers: Parameters<typeof decideFromDecisionAnswers>[0]['answers']) =>
    decideFromDecisionAnswers({ answers, threshold: 0.7, knownIssueIds: ['issue-1'] });

  it('opens an issue for a confident problem that is not a how-to', () => {
    expect(
      decide({
        needs_bc: { noul: 0.9 },
        is_how_to: { noul: 0.1 },
        app: { choice: 'BLOY', probabilities: { BLOY: 0.8, other: 0.2 } },
      }),
    ).toEqual({ action: 'OPEN', matchesIssueId: null, issueProbability: 0.9, appNames: ['BLOY'] });
  });

  it('ignores how-to questions and probabilities under the threshold', () => {
    expect(decide({ needs_bc: { noul: 0.9 }, is_how_to: { noul: 0.6 } }).action).toBe('IGNORE');
    expect(decide({ needs_bc: { noul: 0.69 }, is_how_to: { noul: 0.01 } }).action).toBe('IGNORE');
  });

  it('appends to a known open issue matched with enough probability', () => {
    expect(
      decide({
        needs_bc: { noul: 0.2 },
        same_issue: { choice: 'issue-1', probabilities: { 'issue-1': 0.8, other: 0.2 } },
      }),
    ).toMatchObject({ action: 'APPEND', matchesIssueId: 'issue-1' });
  });

  it('never appends to an unknown issue, a weak match or the other option', () => {
    expect(decide({ same_issue: { choice: 'issue-9', probabilities: { 'issue-9': 0.99 } } }).action).toBe('IGNORE');
    expect(decide({ same_issue: { choice: 'issue-1', probabilities: { 'issue-1': 0.5 } } }).action).toBe('IGNORE');
    expect(decide({ same_issue: { choice: OTHER_OPTION, probabilities: { other: 0.99 } } }).action).toBe('IGNORE');
  });

  it('treats a missing response as no decision', () => {
    expect(decide(null)).toEqual({ action: 'IGNORE', matchesIssueId: null, issueProbability: 0, appNames: [] });
  });
});

describe('isDecisionModel', () => {
  it('routes only gemini-decision models to the Decisions API', () => {
    expect(isDecisionModel('gemini-decision-1')).toBe(true);
    expect(isDecisionModel('gemini-2.5-flash-lite')).toBe(false);
  });
});
