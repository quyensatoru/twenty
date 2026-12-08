import { MetadataApiClient } from 'twenty-client-sdk/metadata';

export type ShiftActor = {
  workspaceMemberId: string | null;
  permissionFlags: string[];
};

type CurrentUserResult = {
  currentUser?: {
    workspaceMember?: { id?: string | null } | null;
    currentUserWorkspace?: { permissionFlags?: string[] | null } | null;
  } | null;
};

// Runs inside an authenticated route, where the metadata client carries the
// CALLER's token, so `currentUser` is the member who clicked — never the
// application. Every route resolves the actor this way before touching data.
// The execution context already carries the member id; the query only adds the
// permission flags that make a workspace admin.
export const readActor = async (
  contextWorkspaceMemberId: string | null,
): Promise<ShiftActor> => {
  const { currentUser } = (await new MetadataApiClient().query({
    currentUser: {
      workspaceMember: { id: true },
      currentUserWorkspace: { permissionFlags: true },
    },
  })) as CurrentUserResult;

  return {
    workspaceMemberId:
      contextWorkspaceMemberId ?? currentUser?.workspaceMember?.id ?? null,
    permissionFlags: currentUser?.currentUserWorkspace?.permissionFlags ?? [],
  };
};
