import { FieldType } from 'twenty-sdk/define';

import appReviewObject from '../../../objects/app-review.object';
import bonusDisputeObject from '../../../objects/bonus-dispute.object';
import bonusItemObject from '../../../objects/bonus-item.object';
import bonusMonthObject from '../../../objects/bonus-month.object';
import crispResponseWaitObject from '../../../objects/crisp-response-wait.object';
import monthlyTimesheetObject from '../../../objects/monthly-timesheet.object';
import shiftActivityLogObject from '../../../objects/shift-activity-log.object';
import shiftMemberObject from '../../../objects/shift-member.object';
import shiftNotificationObject from '../../../objects/shift-notification.object';
import shiftRequestObject from '../../../objects/shift-request.object';
import shiftSettingObject from '../../../objects/shift-setting.object';
import shiftTemplateObject from '../../../objects/shift-template.object';
import shiftWeekSubmissionObject from '../../../objects/shift-week-submission.object';
import shiftObject from '../../../objects/shift.object';
import specialDayObject from '../../../objects/special-day.object';
import { type ApiClient } from '../../../types/api-client';
import { normalizeApiClient } from '../normalize-api-client.util';

type Row = Record<string, unknown>;

const OBJECTS = [
  appReviewObject,
  bonusDisputeObject,
  bonusItemObject,
  bonusMonthObject,
  crispResponseWaitObject,
  monthlyTimesheetObject,
  shiftActivityLogObject,
  shiftMemberObject,
  shiftNotificationObject,
  shiftRequestObject,
  shiftSettingObject,
  shiftTemplateObject,
  shiftWeekSubmissionObject,
  shiftObject,
  specialDayObject,
].map((definition) => definition.config);

const TEXT_FIELDS_BY_OBJECT_NAME = new Map<string, Set<string>>();

for (const object of OBJECTS) {
  const names = new Set(
    (object.fields ?? [])
      .filter((field) => field.type === FieldType.TEXT)
      .map((field) => field.name),
  );

  TEXT_FIELDS_BY_OBJECT_NAME.set(object.nameSingular, names);
  TEXT_FIELDS_BY_OBJECT_NAME.set(object.namePlural, names);
}

TEXT_FIELDS_BY_OBJECT_NAME.set(
  'workspaceMembers',
  new Set(['userEmail', 'locale', 'avatarUrl', 'timeZone']),
);

const readObjectName = (entryName: string): string => {
  const bare = entryName.replace(
    /^(create|update|delete|destroy|restore|upsert)/,
    '',
  );

  return bare === entryName
    ? entryName
    : bare.charAt(0).toLowerCase() + bare.slice(1);
};

const blankNullText = (record: unknown, textFields: Set<string>): unknown => {
  if (typeof record !== 'object' || record === null || Array.isArray(record)) {
    return record;
  }

  return Object.fromEntries(
    Object.entries(record as Row).map(([key, value]) => [
      key,
      value === null && textFields.has(key) ? '' : value,
    ]),
  );
};

const blankEntry = (value: unknown, textFields: Set<string>): unknown => {
  if (Array.isArray(value)) {
    return value.map((record) => blankNullText(record, textFields));
  }

  if (typeof value !== 'object' || value === null) {
    return value;
  }

  const edges = (value as { edges?: unknown }).edges;

  if (Array.isArray(edges)) {
    return {
      ...value,
      edges: edges.map((edge: { node?: unknown }) => ({
        ...edge,
        node: blankNullText(edge.node, textFields),
      })),
    };
  }

  return blankNullText(value, textFields);
};

const blankResult = (result: unknown): unknown => {
  if (typeof result !== 'object' || result === null) {
    return result;
  }

  return Object.fromEntries(
    Object.entries(result as Row).map(([name, value]) => {
      const textFields = TEXT_FIELDS_BY_OBJECT_NAME.get(readObjectName(name));

      return [
        name,
        textFields === undefined ? value : blankEntry(value, textFields),
      ];
    }),
  );
};

const isIdField = (name: string): boolean => name === 'id' || /Id$/.test(name);

// The live API refuses '' where a filter compares a UUID field.
const assertNoEmptyIds = (filter: unknown): void => {
  if (Array.isArray(filter)) {
    filter.forEach(assertNoEmptyIds);

    return;
  }

  if (typeof filter !== 'object' || filter === null) {
    return;
  }

  for (const [key, condition] of Object.entries(filter as Row)) {
    if (key === 'and' || key === 'or' || key === 'not') {
      assertNoEmptyIds(condition);
      continue;
    }

    if (
      !isIdField(key) ||
      typeof condition !== 'object' ||
      condition === null
    ) {
      continue;
    }

    for (const operand of Object.values(condition as Row)) {
      if (operand === '' || (Array.isArray(operand) && operand.includes(''))) {
        throw new Error(`Invalid UUID value '' for field "${key}"`);
      }
    }
  }
};

const readFilters = (request: Record<string, unknown>): unknown[] =>
  Object.values(request).map(
    (definition) =>
      (definition as { __args?: { filter?: unknown } } | null)?.__args?.filter,
  );

// Answers like the live API: every NULL text field of a query node or a
// mutation result comes back as '', and '' in an id filter is refused.
export const withLiveEmptyText = (client: ApiClient): ApiClient => ({
  query: async (request) => {
    readFilters(request).forEach(assertNoEmptyIds);

    return blankResult(await client.query(request));
  },
  mutation: async (request) => blankResult(await client.mutation(request)),
});

// What createAppClient hands the routes, over a fake that answers like the
// live API.
export const createLiveAppClient = (client: ApiClient): ApiClient =>
  normalizeApiClient(withLiveEmptyText(client));
