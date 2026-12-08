// Same shape and guard as twenty-shared's LogicFunctionHttpResponse, declared
// here because a logic function must not import twenty-shared.
export type LogicFunctionHttpResponse = {
  __twentyHttpResponse: true;
  body: unknown;
  status?: number;
  headers?: Record<string, string>;
};

export const isLogicFunctionHttpResponse = (
  value: unknown,
): value is LogicFunctionHttpResponse =>
  typeof value === 'object' &&
  value !== null &&
  (value as Record<string, unknown>).__twentyHttpResponse === true;

// A role denial is a real HTTP 403, not the `success: false` body with status
// 200 that a business rejection uses, so a client cannot mistake it for one.
export const forbidden = (message: string): LogicFunctionHttpResponse => ({
  __twentyHttpResponse: true,
  status: 403,
  body: { success: false, error: message },
});
