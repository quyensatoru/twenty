import { MetadataApiClient } from 'twenty-client-sdk/metadata';

import { MEMBER_PROFILE_OBJECT_UID, TEAM_EVENT_OBJECT_UID } from '../../constants/universal-identifiers';

export type MomentsPermissions = {
  canManageEvents: boolean;
  canEditMemberProfiles: boolean;
};

export const NO_MOMENTS_PERMISSIONS: MomentsPermissions = {
  canManageEvents: false,
  canEditMemberProfiles: false,
};

type ObjectNode = { id?: string | null; universalIdentifier?: string | null };

type ObjectRecordsPermissionsNode = {
  objectMetadataId?: string | null;
  canUpdateAllRecords?: boolean | null;
  rowLevelRecordsPermissions?: { canUpdateRecords?: boolean | null }[] | null;
};

export const buildMomentsPermissions = ({
  objects,
  objectRecordsPermissions,
}: {
  objects: ObjectNode[];
  objectRecordsPermissions: ObjectRecordsPermissionsNode[];
}): MomentsPermissions => {
  const canUpdate = (objectUniversalIdentifier: string): boolean => {
    const objectId = objects.find((object) => object.universalIdentifier === objectUniversalIdentifier)?.id;

    return objectRecordsPermissions.some(
      (permission) =>
        permission.objectMetadataId === objectId &&
        (permission.canUpdateAllRecords === true ||
          (permission.rowLevelRecordsPermissions ?? []).some((rule) => rule.canUpdateRecords === true)),
    );
  };

  return {
    canManageEvents: canUpdate(TEAM_EVENT_OBJECT_UID),
    canEditMemberProfiles: canUpdate(MEMBER_PROFILE_OBJECT_UID),
  };
};

// Only hides controls: the server still enforces the member's role on every write.
export const resolveMomentsPermissions = async (): Promise<MomentsPermissions> => {
  const result = (await new MetadataApiClient().query({
    currentUser: {
      currentUserWorkspace: {
        // @ts-expect-error -- added in 2.77, the pinned client SDK types predate it
        objectRecordsPermissions: {
          objectMetadataId: true,
          canUpdateAllRecords: true,
          rowLevelRecordsPermissions: { canUpdateRecords: true },
        },
      },
    },
    objects: {
      __args: {
        paging: { first: 2 },
        filter: { universalIdentifier: { in: [TEAM_EVENT_OBJECT_UID, MEMBER_PROFILE_OBJECT_UID] } },
      },
      edges: { node: { id: true, universalIdentifier: true } },
    },
  })) as {
    currentUser?: { currentUserWorkspace?: { objectRecordsPermissions?: ObjectRecordsPermissionsNode[] | null } | null } | null;
    objects?: { edges?: { node?: ObjectNode }[] };
  };

  return buildMomentsPermissions({
    objects: (result.objects?.edges ?? []).flatMap((edge) => (edge.node ? [edge.node] : [])),
    objectRecordsPermissions: result.currentUser?.currentUserWorkspace?.objectRecordsPermissions ?? [],
  });
};
