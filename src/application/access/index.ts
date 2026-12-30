import type { StaffSession } from "@/application/ports";
import { changePassword } from "./change-password";
import { createConnectorMethods } from "./connector";
import { firstAccess } from "./first-access";
import type { AccessGateway } from "./guard";
import { createRecoveryMethods } from "./recovery";
import { createSecondFactorMethods } from "./second-factor";
import { type AccessDependencies, type AccessPolicy, createSessionMethods } from "./sessions";
import { signIn } from "./sign-in";

export {
  connectorSession,
  isAssistantAddress,
  redeemConnectorCode,
  registerConnector,
  requireConnector,
} from "./connector";
export { isFirstAccess } from "./first-access";
export { type AccessGateway, type GuardedGateway, guardStaff } from "./guard";
export { findLink, issueLink, adjustLinks, revokeLinks } from "./links";
export { isAcceptablePassword } from "./password-rules";
export { type AccessDependencies, AccessDenied, type AccessPolicy, requireStaff } from "./sessions";
export { answersLocked, carryUnlock, checkLastDigits, grantUnlock, isUnlocked } from "./unlock";

/** Entrar, sair e cuidar da própria conta. */
export const createAccessUseCases = (
  deps: AccessDependencies,
  session: StaffSession,
  policy: AccessPolicy,
): AccessGateway => ({
  signIn: signIn(deps, session),
  firstAccess: firstAccess(deps, session, policy),
  changePassword: changePassword(deps, session, policy),
  ...createSessionMethods(deps, session, policy),
  ...createSecondFactorMethods(deps, session, policy),
  ...createRecoveryMethods(deps, session, policy),
  ...createConnectorMethods(deps, session, policy),
});
