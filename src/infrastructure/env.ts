import { createMailer, type MailEnvironment } from "./mail";
import { readKeys, type SecurityKeys } from "./security/keyring";

export interface Environment {
  isProduction: boolean;
  /** O endereço público, sem barra no fim. Entra nos links que saem por mensagem. */
  site: string;
  /** Com HTTPS os cookies ganham `Secure` e o prefixo `__Host-`. Só `localhost` pode ficar sem. */
  isSecure: boolean;
  databaseUrl: string;
  keys: SecurityKeys;
  mail: MailEnvironment;
  /** `REQUIRE_TOTP=1`: o painel só abre com o segundo fator ligado. */
  requireTotp: boolean;
  /**
   * `TRUSTED_PROXY=1`: há um proxy nosso na frente, e o último endereço de `X-Forwarded-For` foi ele que escreveu. Em
   * produção a resposta é obrigatória, seja qual for.
   */
  trustsProxy: boolean;
}

type Variables = Record<string, string | undefined>;

/** Traz todos os problemas de uma vez, e nunca um valor: esta mensagem vai para o log da partida. */
export class EnvironmentError extends Error {
  override readonly name = "EnvironmentError";
  constructor(readonly problems: readonly string[]) {
    super(`O ambiente não está pronto.\n${problems.map((problem) => `- ${problem}`).join("\n")}`);
  }
}

export function readEnvironment(env: Variables): Environment {
  const problems: string[] = [];
  const attempt = <T>(read: () => T): T | null => {
    try {
      return read();
    } catch (error) {
      problems.push(error instanceof Error ? error.message : "Erro desconhecido.");
      return null;
    }
  };

  const isProduction = env["NODE_ENV"] === "production";
  const { SMTP_URL, MAIL_FROM, MAIL_TO } = env;
  const mail = { SMTP_URL, MAIL_FROM, MAIL_TO };
  const databaseUrl = attempt(() => readDatabaseUrl(env["DATABASE_URL"]));
  const site = attempt(() => readSite(env["APP_URL"], isProduction));
  const keys = attempt(() => readKeys(env));
  attempt(() => createMailer(mail));
  const requireTotp = attempt(() => readSwitch(env, "REQUIRE_TOTP"));
  const trustsProxy = attempt(() => readSwitch(env, "TRUSTED_PROXY"));

  // Sem saber, todas as visitas dividem um limite, e cinco senhas erradas de qualquer lugar trancam a entrada.
  if (isProduction && site?.protocol === "https:" && !env["TRUSTED_PROXY"]) {
    problems.push("Falta TRUSTED_PROXY: 1 com um proxy seu na frente, 0 sem nenhum.");
  }

  if (!databaseUrl || !site || !keys || requireTotp === null || trustsProxy === null || problems.length > 0) {
    throw new EnvironmentError(problems);
  }
  const isSecure = site.protocol === "https:";
  return { isProduction, site: site.origin, isSecure, databaseUrl, keys, mail, requireTotp, trustsProxy };
}

function readDatabaseUrl(text: string | undefined): string {
  if (!text) throw new Error("Falta DATABASE_URL.");
  const isPostgres = URL.canParse(text) && /^postgres(ql)?:$/.test(new URL(text).protocol);
  if (!isPostgres) throw new Error("DATABASE_URL precisa começar com postgres://.");
  return text;
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

function readSite(text: string | undefined, isProduction: boolean): URL {
  if (!text) throw new Error("Falta APP_URL.");
  const url = URL.canParse(text) ? new URL(text) : null;
  if (!url || !/^https?:$/.test(url.protocol)) throw new Error("APP_URL precisa ser um endereço, como https://….");
  // Atrás de um caminho, o cookie do link valeria também para os vizinhos.
  if (url.pathname !== "/" || url.search || url.hash) throw new Error("APP_URL vai só até o domínio, sem caminho.");
  if (isProduction && url.protocol !== "https:" && !LOOPBACK.has(url.hostname)) {
    throw new Error("APP_URL precisa de https:// em produção.");
  }
  return url;
}

/** "true" ligaria a proteção na cabeça de quem escreveu e a deixaria desligada aqui. Melhor não subir. */
function readSwitch(env: Variables, name: string): boolean {
  const text = env[name] ?? "";
  if (!["", "0", "1"].includes(text)) throw new Error(`${name} só aceita 1 ou 0.`);
  return text === "1";
}
