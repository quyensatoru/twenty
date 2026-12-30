import { describe, expect, it } from 'vitest';

import { MEMBER_PROFILE_OBJECT_UID, TEAM_EVENT_OBJECT_UID } from '../../../constants/universal-identifiers';
import { buildMomentsPermissions } from '../resolve-moments-permissions.util';

const objects = [
  { id: 'team-event-id', universalIdentifier: TEAM_EVENT_OBJECT_UID },
  { id: 'member-profile-id', universalIdentifier: MEMBER_PROFILE_OBJECT_UID },
];

describe('buildMomentsPermissions', () => {
  it('allows both actions when the role can update both objects', () => {
    expect(
      buildMomentsPermissions({
        objects,
        objectRecordsPermissions: [
          { objectMetadataId: 'team-event-id', canUpdateAllRecords: true },
          { objectMetadataId: 'member-profile-id', canUpdateAllRecords: true },
        ],
      }),
    ).toEqual({ canManageEvents: true, canEditMemberProfiles: true });
  });

  it('denies both actions for a read-only role', () => {
    expect(
      buildMomentsPermissions({
        objects,
        objectRecordsPermissions: [
          { objectMetadataId: 'team-event-id', canUpdateAllRecords: false },
          { objectMetadataId: 'member-profile-id', canUpdateAllRecords: false },
        ],
      }),
    ).toEqual({ canManageEvents: false, canEditMemberProfiles: false });
  });

  it('denies an action when the object or its permission is missing', () => {
    expect(
      buildMomentsPermissions({
        objects: [{ id: 'team-event-id', universalIdentifier: TEAM_EVENT_OBJECT_UID }],
        objectRecordsPermissions: [{ objectMetadataId: 'team-event-id', canUpdateAllRecords: true }],
      }),
    ).toEqual({ canManageEvents: true, canEditMemberProfiles: false });
  });

  it('allows an action a role grants on some records only', () => {
    expect(
      buildMomentsPermissions({
        objects,
        objectRecordsPermissions: [
          {
            objectMetadataId: 'team-event-id',
            canUpdateAllRecords: false,
            rowLevelRecordsPermissions: [{ canUpdateRecords: true }],
          },
        ],
      }),
    ).toEqual({ canManageEvents: true, canEditMemberProfiles: false });
  });
});
