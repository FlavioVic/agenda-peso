import "server-only";
import { cookies, headers } from "next/headers";
import type { DeviceSession, Origin, PatientSession, StaffSession } from "@/application/ports";
import { clientAddress } from "@/infrastructure/security/client-address";
import { describeDevice } from "@/infrastructure/security/device-name";
import type { Server } from "@/infrastructure/composition";

type CookieName = keyof typeof COOKIES;

const COOKIES = {
  link: "ap_consulta",
  unlock: "ap_aparelho",
  session: "ap_equipe",
  knownDevice: "ap_conhecido",
} as const;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * Quem escreve é o proxy.ts, por cima do que vier de fora. Nem todo endereço passa por ele, e isto vai para o log e para
 * a trilha, que não se apaga: o que não tem a forma dele não entra.
 */
export function readRequestId(sent: Pick<Headers, "get">): string | null {
  const id = sent.get("x-request-id");
  return id !== null && UUID.test(id) ? id : null;
}

export async function originOf({ environment, dependencies }: Server): Promise<Origin> {
  const sent = await headers();
  return {
    address: clientAddress({
      forwardedFor: sent.get("x-forwarded-for"),
      // O Next põe o do soquete no mesmo cabeçalho que o visitante pode escrever. Sem proxy, não dá para saber qual é.
      socket: null,
      trustProxy: environment.trustsProxy,
    }),
    device: describeDevice(sent.get("user-agent")),
    requestId: readRequestId(sent) ?? dependencies.ids.next(),
  };
}

/** `Lax` e não `Strict`: o paciente chega pelo WhatsApp, e o nutricionista, pelo e-mail. */
const attributes = (isSecure: boolean) => ({ httpOnly: true, secure: isSecure, sameSite: "lax", path: "/" }) as const;

const nameOf = (name: CookieName, isSecure: boolean) => `${isSecure ? "__Host-" : ""}${COOKIES[name]}`;

/** Sem link guardado neste aparelho não há consulta para procurar, e nem se acorda o banco. */
export async function hasPatientLink(): Promise<boolean> {
  const jar = await cookies();
  return [true, false].some((isSecure) => Boolean(jar.get(nameOf("link", isSecure))?.value));
}

async function openDevice<const Name extends CookieName>(
  server: Server,
  names: readonly Name[],
): Promise<DeviceSession<Name>> {
  const { isSecure } = server.environment;
  const { deviceSigner } = server;
  const jar = await cookies();
  const cookieOf = (name: Name) => nameOf(name, isSecure);
  const valueOf = (name: Name) => {
    const value = jar.get(cookieOf(name))?.value || null;
    return name === "knownDevice" ? deviceSigner.read(value) : value;
  };
  return {
    origin: await originOf(server),
    read: async () => Object.fromEntries(names.map((name) => [name, valueOf(name)])) as Record<Name, string | null>,
    async keep(name, value, expiresAt) {
      const kept = name === "knownDevice" ? deviceSigner.sign(value) : value;
      jar.set(cookieOf(name), kept, { ...attributes(isSecure), expires: new Date(expiresAt) });
    },
    async forget(name) {
      // `delete` não repete o `Secure`, e o navegador recusa mexer num cookie `__Host-` sem ele.
      jar.set(cookieOf(name), "", { ...attributes(isSecure), maxAge: 0 });
    },
  };
}

export const openPatientDevice = (server: Server): Promise<PatientSession> => openDevice(server, ["link", "unlock"]);
export const openStaffDevice = (server: Server): Promise<StaffSession> =>
  openDevice(server, ["session", "knownDevice"]);
