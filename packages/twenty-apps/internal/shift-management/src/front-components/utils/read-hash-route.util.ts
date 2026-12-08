import { type ShiftTabKey } from '../../utils/get-shift-tabs.util';

export type HashRoute = {
  tab: string | null;
  // The request form to open on the requests tab ('leave', 'attendance-fix').
  create: string | null;
  shiftId: string | null;
  requestId: string | null;
};

const readParam = (params: URLSearchParams, name: string): string | null => {
  const value = params.get(name)?.trim() ?? '';

  return value.length > 0 ? value : null;
};

// '#tab=requests&shift=<id>&request=<id>', the shape of every notification link.
export const readHashRoute = (hash: string): HashRoute => {
  const params = new URLSearchParams(hash.replace(/^#/, ''));

  return {
    tab: readParam(params, 'tab'),
    create: readParam(params, 'create'),
    shiftId: readParam(params, 'shift'),
    requestId: readParam(params, 'request'),
  };
};

export const buildHashRoute = (route: Partial<HashRoute>): string => {
  const params = new URLSearchParams();

  if (route.tab) {
    params.set('tab', route.tab);
  }

  if (route.create) {
    params.set('create', route.create);
  }

  if (route.shiftId) {
    params.set('shift', route.shiftId);
  }

  if (route.requestId) {
    params.set('request', route.requestId);
  }

  const query = params.toString();

  return query.length > 0 ? `#${query}` : '';
};

// A link can name a tab the caller's role does not have (a manager's link
// opened by a CS): that lands on the role's first tab.
export const pickActiveTab = (
  tabs: readonly ShiftTabKey[],
  requestedTab: string | null,
): ShiftTabKey | null =>
  tabs.find((tab) => tab === requestedTab) ?? tabs[0] ?? null;
