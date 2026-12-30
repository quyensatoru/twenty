import { ApplicationRegistrationSourceType } from 'src/engine/core-modules/application/application-registration/enums/application-registration-source-type.enum';
import { type ApplicationCallerOperation } from 'src/engine/core-modules/application/types/application-caller-operation.type';

// Fork only: our own apps, all deployed as local, run each other's functions.
// The member's role is still checked; marketplace apps stay limited to their own.
export const getRestrictedCallingApplication = (
  callingApplication: ApplicationCallerOperation['callingApplication'],
): ApplicationCallerOperation['callingApplication'] =>
  callingApplication?.sourceType === ApplicationRegistrationSourceType.LOCAL
    ? undefined
    : callingApplication;
