import type { StaffGateway } from "@/application/contracts";
import type {
  Dependencies,
  Links,
  PasswordHasher,
  Repositories,
  StaffSession,
  StaffSessionRecord,
} from "@/application/ports";
import { id as sessionId } from "@/application/shared/schemas";
import { addMinutes } from "@/domain/scheduling/time";
import type { Instant } from "@/domain/scheduling/types";
import { rememberDevice } from "./known-device";

const HOURS_OPEN = 12;
const IDLE_MINUTES = 30;

export interface AccessDependencies extends Pick<
  Dependencies,
  "unitOfWork" | "clock" | "ids" | "tokens" | "totp" | "limiter"
> {
  links: Pick<Links, "connector">;
  passwords: PasswordHasher & {
    /** Feito com parâmetros antigos. Refazer só dá enquanto a senha está à mão, que é na entrada. */
    isOutdated?(hash: string): boolean;
  };
}

export interface AccessPolicy {
  /** `REQUIRE_TOTP=1`: sem segundo fator ligado, só dá para ligar ou sair. */
  requireTotp: boolean;
  /** Vitrine: a senha é de todo mundo que visita, e nenhum deles pode trocá-la e trancar os outros. */
  isShared?: boolean;
  /** `SETUP_CODE`: abre a primeira entrada, enquanto ninguém criou a senha. */
  setupCode?: string | null;
}

/** As telas nem mostram estes botões na vitrine. Quem chegou aqui chamou o endereço à mão. */
export function refuseIfShared({ isShared }: AccessPolicy): void {
  if (isShared) throw new Error("A senha deste endereço é compartilhada, e a conta não muda por aqui.");
}

/** `signed_out` leva para a entrada. `totp_required` leva para ligar o segundo fator. */
export class AccessDenied extends Error {
  override readonly name = "AccessDenied";
  constructor(readonly reason: "signed_out" | "totp_required") {
    super("Sem acesso ao painel.");
  }
}

/** Confere a sessão no banco e conta como uso. Lança `AccessDenied`, porque nenhuma tela chega aqui sem ter entrado. */
export async function requireStaff(
  { unitOfWork, clock, tokens }: Pick<Dependencies, "unitOfWork" | "clock" | "tokens">,
  session: StaffSession,
  { requireTotp }: AccessPolicy,
): Promise<StaffSessionRecord> {
  const { session: token } = await session.read();
  if (!token) throw new AccessDenied("signed_out");
  const hash = await tokens.hash(token);
  const now = clock.now();
  const { current, hasTotp } = await unitOfWork.run(async ({ sessions, account }) => {
    const open = await sessions.find(hash, now);
    // Chave de assistente posta num cookie não abre o painel, nem o contrário.
    const found = open?.use === (session.use ?? "panel") ? open : null;
    if (found?.idleUntil) await sessions.touch(found.id, idleLimit(now));
    return { current: found, hasTotp: !requireTotp || (await account.read()).totpSecret !== null };
  });
  if (!current) throw new AccessDenied("signed_out");
  if (!hasTotp) throw new AccessDenied("totp_required");
  return current;
}

const idleLimit = (now: Instant) => addMinutes(now, IDLE_MINUTES);

export interface OpenedSession {
  token: string;
  record: StaffSessionRecord;
}

/** Prepara a sessão nova. Só vale depois de gravada, e só chega ao aparelho depois disso. */
export async function createSession(
  { clock, ids, tokens }: Pick<Dependencies, "clock" | "ids" | "tokens">,
  { device, own }: { device: string; own: boolean },
): Promise<OpenedSession> {
  const now = clock.now();
  const token = tokens.create();
  const record = {
    id: ids.next(),
    hash: await tokens.hash(token),
    use: "panel" as const,
    device,
    startedAt: now,
    expiresAt: addMinutes(now, HOURS_OPEN * 60),
    idleUntil: own ? null : idleLimit(now),
  };
  return { token, record };
}

/**
 * Só `keepId` continua aberta, e nenhum aparelho dispensa mais o código. Devolve desde quando um aparelho volta a
 * ser conhecido: um milissegundo depois, para alcançar também quem entrou neste mesmo instante.
 */
export async function forgetOtherDevices(
  { account, sessions }: Pick<Repositories, "account" | "sessions">,
  keepId: string,
  now: Instant,
): Promise<Instant> {
  const devicesValidFrom = new Date(Date.parse(now) + 1).toISOString();
  await account.update({ devicesValidFrom });
  await sessions.endOthers(keepId, now);
  return devicesValidFrom;
}

type SessionMethods = Pick<StaffGateway, "signOut" | "security" | "endSession" | "endOtherSessions">;

export function createSessionMethods(
  deps: AccessDependencies,
  session: StaffSession,
  policy: AccessPolicy,
): SessionMethods {
  const { unitOfWork, clock, tokens, links } = deps;
  return {
    async signOut() {
      const { session: token } = await session.read();
      if (!token) return;
      const hash = await tokens.hash(token);
      const now = clock.now();
      await unitOfWork.run(async ({ sessions }) => {
        const current = await sessions.find(hash, now);
        if (current) await sessions.end(current.id, now);
      });
      await session.forget("session");
    },

    async security() {
      const current = await requireStaff(deps, session, policy);
      return unitOfWork.run(async ({ sessions, account }) => {
        const open = await sessions.active(clock.now());
        return {
          isShared: policy.isShared === true,
          connectorUrl: links.connector,
          totpEnabled: (await account.read()).totpSecret !== null,
          recoveryCodesLeft: await account.countRecoveryCodes(),
          sessions: open
            .filter(({ use }) => use !== "code")
            .toSorted((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
            .map(({ id, use, device, startedAt, expiresAt }) => ({
              id,
              isAssistant: use === "connector",
              device,
              startedAt,
              expiresAt,
              current: id === current.id,
            })),
        };
      });
    },

    async endSession(id) {
      const current = await requireStaff(deps, session, policy);
      // Endereço digitado à mão: é uma sessão que não existe, e o banco lançaria.
      if (!sessionId.safeParse(id).success) return;
      await unitOfWork.run(({ sessions }) => sessions.end(id, clock.now()));
      if (id === current.id) await session.forget("session");
    },

    async endOtherSessions() {
      const current = await requireStaff(deps, session, policy);
      const bornAt = await unitOfWork.run((repositories) => forgetOtherDevices(repositories, current.id, clock.now()));
      await rememberDevice(session, deps, { bornAt, own: false });
    },
  };
}
