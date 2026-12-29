import { useEffect, useState } from 'react';

import { CS_SHIFT_ME_ROUTE_PATH } from '../../constants/route-paths';
import { type ShiftMemberRow } from '../../types/shift-member-row';
import { type ShiftSettings } from '../../types/shift-settings';
import { type ShiftRole } from '../../utils/resolve-shift-role.util';
import { getAppRoute, isAccessDeniedError } from '../utils/post-app-route.util';
import { readErrorText } from '../utils/read-error-text.util';

type ShiftMe = {
  success: true;
  workspaceMemberId: string;
  role: ShiftRole | null;
  member: ShiftMemberRow | null;
  settings: ShiftSettings;
  // '' when the page could not be found.
  performancePagePath: string;
};

export type ShiftMeState =
  | { status: 'loading' }
  | { status: 'no-access' }
  | { status: 'error'; message: string }
  | { status: 'ready'; me: ShiftMe & { role: ShiftRole } };

// Who opened the page. Both pages of the app start from it.
export const useShiftMe = () => {
  const [state, setState] = useState<ShiftMeState>({ status: 'loading' });

  const loadMe = async () => {
    setState({ status: 'loading' });

    try {
      const me = await getAppRoute<ShiftMe>(CS_SHIFT_ME_ROUTE_PATH);

      setState(
        me.role === null
          ? { status: 'no-access' }
          : { status: 'ready', me: { ...me, role: me.role } },
      );
    } catch (error) {
      setState(
        isAccessDeniedError(error)
          ? { status: 'no-access' }
          : { status: 'error', message: readErrorText(error) },
      );
    }
  };

  useEffect(() => {
    void loadMe();
  }, []);

  return { state, loadMe };
};
