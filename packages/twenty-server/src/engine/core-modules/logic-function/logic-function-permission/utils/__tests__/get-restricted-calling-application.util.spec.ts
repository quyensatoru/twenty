import { ApplicationRegistrationSourceType } from 'src/engine/core-modules/application/application-registration/enums/application-registration-source-type.enum';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { LogicFunctionPermissionService } from 'src/engine/core-modules/logic-function/logic-function-permission/logic-function-permission.service';
import { ApplicationAccessService } from 'src/engine/permissions/application-access/application-access.service';
import { PermissionsExceptionCode } from 'src/engine/permissions/permissions.exception';

const TASK_MANAGER = { id: 'task-manager', name: 'Task Manager' };
const CUSTOMER_SUPPORT = { id: 'customer-support', name: 'Customer Support' };

const invokeCustomerSupportFrom = async ({
  sourceType,
  canAccessAllApplications = true,
}: {
  sourceType: ApplicationRegistrationSourceType;
  canAccessAllApplications?: boolean;
}) => {
  const applications = [TASK_MANAGER, CUSTOMER_SUPPORT].map((application) => ({
    ...application,
    universalIdentifier: application.id,
    sourceType,
    deletedAt: null,
  }));
  const workspaceCacheService = {
    getOrRecompute: async () => ({
      flatApplicationMaps: {
        byId: Object.fromEntries(
          applications.map((application) => [application.id, application]),
        ),
        idByUniversalIdentifier: {},
      },
    }),
  };
  const applicationAccessService = new ApplicationAccessService(
    workspaceCacheService as never,
    {} as never,
  );

  jest
    .spyOn(applicationAccessService, 'resolveReachableApplications')
    .mockImplementation(async ({ callingApplication }) =>
      canAccessAllApplications && callingApplication === undefined
        ? { type: 'all' }
        : {
            type: 'some',
            applicationIds: new Set(
              canAccessAllApplications ? [TASK_MANAGER.id] : [],
            ),
          },
    );

  return new LogicFunctionPermissionService(
    {
      findPermissionFlagUniversalIdentifiersNotGranted: async () => [],
    } as never,
    applicationAccessService,
    workspaceCacheService as never,
  ).assertCanInvokeOrThrow({
    authContext: {
      type: 'user',
      workspace: { id: 'workspace-id' },
    } as unknown as WorkspaceAuthContext,
    callingApplication: applications[0],
    flatLogicFunction: {
      name: 'issue-conversations',
      applicationId: CUSTOMER_SUPPORT.id,
      requiredPermissionFlagUniversalIdentifiers: [],
    },
  });
};

describe('running a function of another application', () => {
  it('should let a local application run it', async () => {
    await expect(
      invokeCustomerSupportFrom({
        sourceType: ApplicationRegistrationSourceType.LOCAL,
      }),
    ).resolves.toBeUndefined();
  });

  it('should still refuse a member whose role does not give access to it', async () => {
    await expect(
      invokeCustomerSupportFrom({
        sourceType: ApplicationRegistrationSourceType.LOCAL,
        canAccessAllApplications: false,
      }),
    ).rejects.toMatchObject({
      code: PermissionsExceptionCode.APPLICATION_NOT_AUTHORIZED,
    });
  });

  it('should refuse an application installed from a registry', async () => {
    await expect(
      invokeCustomerSupportFrom({
        sourceType: ApplicationRegistrationSourceType.NPM,
      }),
    ).rejects.toMatchObject({
      code: PermissionsExceptionCode.APPLICATION_NOT_AUTHORIZED,
    });
  });
});
