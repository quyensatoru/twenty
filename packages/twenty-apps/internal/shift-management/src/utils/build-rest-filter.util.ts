type FilterValue = string | number | boolean;

// The REST read is a GET: a longer list overflows the URL (414/431).
export const REST_IN_FILTER_MAX_VALUES = 50;

const formatValue = (value: unknown): string => {
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }

  if (typeof value !== 'string') {
    throw new Error(`Cannot write ${JSON.stringify(value)} in a REST filter.`);
  }

  // A quoted value may hold commas and parentheses; the server has no escape.
  if (value.includes('"')) {
    throw new Error(`Cannot write ${value} in a REST filter.`);
  }

  return `"${value}"`;
};

const formatCondition = (
  field: string,
  operator: string,
  operand: unknown,
): string => {
  if (operator === 'is') {
    return `${field}[is]:${String(operand)}`;
  }

  if (Array.isArray(operand)) {
    if (operand.length > REST_IN_FILTER_MAX_VALUES) {
      throw new Error(
        `A REST list filter takes at most ${REST_IN_FILTER_MAX_VALUES} values; read in chunks.`,
      );
    }

    return `${field}[${operator}]:[${operand.map(formatValue).join(',')}]`;
  }

  return `${field}[${operator}]:${formatValue(operand as FilterValue)}`;
};

const joinAll = (conjunction: 'and' | 'or', parts: string[]): string => {
  if (parts.length === 0) {
    throw new Error('A REST filter needs at least one condition.');
  }

  return parts.length === 1 ? parts[0] : `${conjunction}(${parts.join(',')})`;
};

// The GraphQL filter shape the readers already use ({ and: [...], field:
// { op: value } }) written in the REST syntax: field[op]:"value", and(...),
// or(...).
export const buildRestFilter = (filter: Record<string, unknown>): string => {
  const parts = Object.entries(filter).flatMap(([key, condition]) => {
    if (key === 'and' || key === 'or') {
      const clauses = (condition as Record<string, unknown>[]).map(
        buildRestFilter,
      );

      return [joinAll(key, clauses)];
    }

    return Object.entries(condition as Record<string, unknown>).map(
      ([operator, operand]) => formatCondition(key, operator, operand),
    );
  });

  return joinAll('and', parts);
};

export const buildRestOrderBy = (orderBy: Record<string, string>[]): string =>
  orderBy
    .flatMap((clause) =>
      Object.entries(clause).map(
        ([field, direction]) => `${field}[${direction}]`,
      ),
    )
    .join(',');
