import { describe, expect, it } from 'vitest';

import {
  buildDecisionQuestions,
  decideFromDecisionAnswers,
  isDecisionModel,
  OTHER_OPTION,
  readAppCandidates,
} from '../automation-decision.util';

const openIssue = {
  id: 'issue-1',
  title: 'Points not awarded',
  classification: 'Points',
  appNames: ['BLOY'],
};

describe('buildDecisionQuestions', () => {
  it('asks only the two yes/no questions when there is nothing to match', () => {
    expect(Object.keys(buildDecisionQuestions({ openIssues: [] }))).toEqual([
      'needs_bc',
      'is_how_to',
    ]);
  });

  it('offers each open issue with an other option', () => {
    const questions = buildDecisionQuestions({ openIssues: [openIssue] });

    expect(questions.same_issue).toMatchObject({
      type: 'choice',
      criteria: { 'issue-1': 'Points not awarded | Points | BLOY', [OTHER_OPTION]: expect.any(String) },
    });
    expect(questions.app).toBeUndefined();
  });

  it('asks for the app only between products sharing a Crisp website', () => {
    const questions = buildDecisionQuestions({
      openIssues: [],
      appCandidates: readAppCandidates('MIDA'),
    });

    expect(Object.keys((questions.app as { criteria: Record<string, string> }).criteria)).toEqual([
      'MIDA',
      'FRAUD',
    ]);
    expect(readAppCandidates('EU')).toEqual(['BLOY', 'EU']);
    expect(readAppCandidates('SHOPIFY')).toEqual([]);
    expect(readAppCandidates(null)).toEqual([]);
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
        app: { choice: 'FRAUD', probabilities: { FRAUD: 0.8, MIDA: 0.2 } },
      }),
    ).toEqual({ action: 'OPEN', matchesIssueId: null, issueProbability: 0.9, appName: 'FRAUD' });
  });

  it('keeps the session app when the product pick is not confident', () => {
    expect(
      decide({
        needs_bc: { noul: 0.9 },
        is_how_to: { noul: 0.1 },
        app: { choice: 'FRAUD', probabilities: { FRAUD: 0.6, MIDA: 0.4 } },
      }).appName,
    ).toBeNull();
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
    expect(decide(null)).toEqual({ action: 'IGNORE', matchesIssueId: null, issueProbability: 0, appName: null });
  });
});

describe('isDecisionModel', () => {
  it('routes only gemini-decision models to the Decisions API', () => {
    expect(isDecisionModel('gemini-decision-1')).toBe(true);
    expect(isDecisionModel('gemini-2.5-flash-lite')).toBe(false);
  });
});
