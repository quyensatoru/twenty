import { useUserId } from 'twenty-sdk/front-component';

import { type BdMember } from '../../utils/bd-contact';
import { fetchBdMembers } from '../../utils/fetch-bd-contact';
import { createBdClient } from '../utils/bd-client';
import { useLoad } from './use-load';

export const useBdMembers = (): {
  members: BdMember[];
  currentMemberId: string | null;
  isLoaded: boolean;
} => {
  const userId = useUserId();
  const { result, errorMessage } = useLoad('members', () =>
    fetchBdMembers(createBdClient()),
  );
  const members = result ?? [];

  return {
    members,
    currentMemberId:
      members.find((member) => member.userId === userId)?.id ?? null,
    isLoaded: result !== null || errorMessage !== null,
  };
};
