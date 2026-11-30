import { type ClassificationAction } from './automation-classification.util';

export type DecisionQuestion =
  | {
      type: 'noul';
      instructions: string;
      criteria?: { true_description: string; false_description: string };
    }
  | { type: 'choice'; instructions: string; criteria: Record<string, string> };

export type DecisionAnswer = {
  type?: string;
  noul?: number;
  choice?: string;
  probabilities?: Record<string, number>;
  confidence?: number;
};

export type DecisionOpenIssue = {
  id: string;
  title: string | null;
  classification: string | null;
  appNames: string[] | null;
};

export const OTHER_OPTION = 'other';

const LAST_MESSAGE_SCOPE =
  'The input is a support chat transcript, oldest first. Judge only the LAST Customer message, using earlier lines as context.';

const toOptionId = (value: string): string => value.trim();

// One Decisions API call answers every question; the transcript is the
// shared input, so each question only carries its own instructions.
export const buildDecisionQuestions = ({
  openIssues,
  appNames,
}: {
  openIssues: DecisionOpenIssue[];
  appNames: string[];
}): Record<string, DecisionQuestion> => {
  const questions: Record<string, DecisionQuestion> = {
    needs_bc: {
      type: 'noul',
      instructions: `${LAST_MESSAGE_SCOPE} Does it report a genuine defect, blocker, data problem, billing error or broken behavior of the product that the business consultant must act on?`,
      criteria: {
        true_description: 'A real problem the customer is experiencing now.',
        false_description:
          'Not a problem: a question, request, thanks, greeting, or a problem already confirmed fixed.',
      },
    },
    is_how_to: {
      type: 'noul',
      instructions: `${LAST_MESSAGE_SCOPE} Is it a setup, configuration or how-to question, a feature request, a thank-you or small talk?`,
    },
  };

  if (openIssues.length > 0) {
    questions.same_issue = {
      type: 'choice',
      instructions: `${LAST_MESSAGE_SCOPE} Is it about one of these open issues of the customer? Pick "${OTHER_OPTION}" when it is about none of them.`,
      criteria: {
        ...Object.fromEntries(
          openIssues.map((issue) => [
            issue.id,
            [issue.title, issue.classification, (issue.appNames ?? []).join(', ')]
              .filter((part) => typeof part === 'string' && part.length > 0)
              .join(' | '),
          ]),
        ),
        [OTHER_OPTION]: 'None of the open issues.',
      },
    };
  }

  const appOptions = [...new Set(appNames.map(toOptionId).filter((name) => name.length > 0))]
    .filter((name) => name !== OTHER_OPTION);

  if (appOptions.length > 0) {
    questions.app = {
      type: 'choice',
      instructions: `${LAST_MESSAGE_SCOPE} Which product is it about?`,
      criteria: {
        ...Object.fromEntries(appOptions.map((name) => [name, `The ${name} app`])),
        [OTHER_OPTION]: 'Another product, or unclear.',
      },
    };
  }

  return questions;
};

export type DecisionOutcome = {
  action: ClassificationAction;
  matchesIssueId: string | null;
  issueProbability: number;
  appNames: string[];
};

const readProbability = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : 0;

const readChoice = (
  answer: DecisionAnswer | undefined,
  threshold: number,
): string | null => {
  if (answer === undefined || typeof answer.choice !== 'string' || answer.choice === OTHER_OPTION) {
    return null;
  }

  return readProbability(answer.probabilities?.[answer.choice]) >= threshold ? answer.choice : null;
};

// A missing or malformed answer counts as "no", so a partial response can
// never open an issue.
export const decideFromDecisionAnswers = ({
  answers,
  threshold,
  knownIssueIds,
}: {
  answers: Record<string, DecisionAnswer> | null | undefined;
  threshold: number;
  knownIssueIds: string[];
}): DecisionOutcome => {
  const issueProbability = readProbability(answers?.needs_bc?.noul);
  const howToProbability = readProbability(answers?.is_how_to?.noul);
  const sameIssue = readChoice(answers?.same_issue, threshold);
  const app = readChoice(answers?.app, 0.5);
  const appNames = app === null ? [] : [app];

  if (sameIssue !== null && knownIssueIds.includes(sameIssue)) {
    return { action: 'APPEND', matchesIssueId: sameIssue, issueProbability, appNames };
  }

  const action: ClassificationAction =
    issueProbability >= threshold && howToProbability < 0.5 ? 'OPEN' : 'IGNORE';

  return { action, matchesIssueId: null, issueProbability, appNames };
};

export const isDecisionModel = (model: string): boolean =>
  model.startsWith('gemini-decision');
