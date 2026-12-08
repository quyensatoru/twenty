import { RestApiClient, RestApiClientError } from 'twenty-client-sdk/rest';

export type RouteErrorValues = Record<string, string | number>;

type RouteResult = {
  success?: boolean;
  error?: string;
  values?: RouteErrorValues;
} & Record<string, unknown>;

// `message` is the route's English template; the front translates it with
// `values` filling its {placeholders}. `status` is the HTTP status of a
// transport failure (403 for a role denial), null for a business rejection.
export class AppRouteError extends Error {
  readonly values: RouteErrorValues;
  readonly status: number | null;

  constructor(
    message: string,
    options: { values?: RouteErrorValues; status?: number | null } = {},
  ) {
    super(message);
    this.name = 'AppRouteError';
    this.values = options.values ?? {};
    this.status = options.status ?? null;
  }
}

const readRouteFailure = (
  body: unknown,
): { error: string; values?: RouteErrorValues } | null => {
  if (typeof body !== 'object' || body === null) {
    return null;
  }

  const { error, values } = body as { error?: unknown; values?: unknown };

  if (typeof error !== 'string') {
    return null;
  }

  return typeof values === 'object' && values !== null
    ? { error, values: values as RouteErrorValues }
    : { error };
};

// A role denial is a real 403 and the client throws on it with the route's
// message buried in the body; business errors answer 200 with
// `success: false`. Both become an AppRouteError carrying message and values.
const unwrapRouteResult = async <TResult extends RouteResult>(
  request: Promise<unknown>,
): Promise<TResult> => {
  let result: TResult;

  try {
    result = (await request) as TResult;
  } catch (error) {
    if (!(error instanceof RestApiClientError)) {
      throw error;
    }

    const failure = readRouteFailure(error.body);

    throw new AppRouteError(failure?.error ?? error.message, {
      values: failure?.values,
      status: error.status,
    });
  }

  if (result?.success !== true) {
    throw new AppRouteError(result?.error ?? 'The request failed.', {
      values: result?.values,
    });
  }

  return result;
};

export const postAppRoute = <TResult extends RouteResult>(
  routePath: string,
  body: Record<string, unknown> = {},
): Promise<TResult> =>
  unwrapRouteResult<TResult>(new RestApiClient().post(`/s${routePath}`, body));

export const getAppRoute = <TResult extends RouteResult>(
  routePath: string,
  query?: Record<string, string>,
): Promise<TResult> =>
  unwrapRouteResult<TResult>(
    new RestApiClient().get(`/s${routePath}`, { query }),
  );

export const isAccessDeniedError = (error: unknown): boolean =>
  error instanceof AppRouteError && error.status === 403;
