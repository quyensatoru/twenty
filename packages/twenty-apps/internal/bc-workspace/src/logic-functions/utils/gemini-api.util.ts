import {
  type DecisionAnswer,
  type DecisionQuestion,
} from '../../utils/automation-decision.util';
import { type GeminiSettings } from './read-bc-settings.util';

const REQUEST_TIMEOUT_MS = 30_000;

export class GeminiApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

// The Kong gateway swaps the placeholder x-goog-api-key for the real key and
// authenticates the caller by the Bearer token, as @google/genai does.
const postGemini = async <TData>(
  gemini: GeminiSettings,
  path: string,
  body: unknown,
): Promise<TData> => {
  const response = await fetch(`${gemini.baseUrl}/v1beta/${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${gemini.apiKey}`,
      'x-goog-api-key': 'unused',
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const payload = (await response.json().catch(() => ({}))) as TData & {
    error?: { code?: unknown; message?: unknown };
  };

  if (!response.ok) {
    const reason =
      typeof payload.error?.message === 'string' ? payload.error.message : response.statusText;

    throw new GeminiApiError(`Gemini ${path} answered HTTP ${response.status}: ${reason}`, response.status);
  }

  return payload;
};

export const requestDecisions = async ({
  gemini,
  input,
  questions,
}: {
  gemini: GeminiSettings;
  input: string;
  questions: Record<string, DecisionQuestion>;
}): Promise<Record<string, DecisionAnswer> | null> => {
  try {
    const result = await postGemini<{ answers?: Record<string, DecisionAnswer> }>(
      gemini,
      'decisions',
      { model: gemini.decisionModel, input, questions },
    );

    return result.answers ?? null;
  } catch (error) {
    // A safety-blocked transcript would fail the same way on every retry.
    if (error instanceof GeminiApiError && error.status === 400) {
      return null;
    }

    throw error;
  }
};

type GenerateContentResponse = {
  candidates?: { content?: { parts?: { text?: unknown }[] } }[];
};

export const generateJson = async ({
  gemini,
  model,
  systemPrompt,
  userPrompt,
}: {
  gemini: GeminiSettings;
  model: string;
  systemPrompt: string;
  userPrompt: string;
}): Promise<string> => {
  const result = await postGemini<GenerateContentResponse>(
    gemini,
    `models/${encodeURIComponent(model)}:generateContent`,
    {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        // 2.5 models think unless the budget is zero; a classifier gains
        // nothing from it but latency and output tokens.
        ...(model.startsWith('gemini-2.5') ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      },
    },
  );

  return (result.candidates?.[0]?.content?.parts ?? [])
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('');
};
