type Variables = Record<string, string | undefined>;

export const APPLICATION_ROLE = "agenda_peso_app";
const PASSWORD = /^[\w-]{24,64}$/;

/**
 * Na Vercel, com o banco da Neon ligado ao projeto, quase tudo já vem no ambiente com outro nome. Aqui vira o que o
 * resto do código lê. Em qualquer outro lugar, devolve o que recebeu.
 */
export function fromHosting(env: Variables): Variables {
  if (env["VERCEL"] !== "1") return env;
  const owner = env["DATABASE_URL_UNPOOLED"];
  const host = env["VERCEL_PROJECT_PRODUCTION_URL"];
  return {
    ...env,
    APP_URL: env["APP_URL"] || (host && `https://${host}`),
    // A Vercel reescreve o X-Forwarded-For com o endereço de quem pediu, e só ele.
    TRUSTED_PROXY: env["TRUSTED_PROXY"] || "1",
    // É com CRON_SECRET que o agendador dela se apresenta.
    SCHEDULER_SECRET: env["SCHEDULER_SECRET"] || env["CRON_SECRET"],
    DATABASE_OWNER_URL: owner && directUrl(owner),
    DATABASE_URL: owner && directUrl(owner, readApplicationPassword(env)),
  };
}

export function readApplicationPassword(env: Variables): string {
  const password = env["APP_DATABASE_PASSWORD"] ?? "";
  if (!PASSWORD.test(password)) throw new Error("APP_DATABASE_PASSWORD precisa de 24 a 64 letras, números, - ou _.");
  return password;
}

/** A Neon entrega o endereço do dono. O produto entra com o papel que não muda tabela nem apaga registro. */
function directUrl(owner: string, applicationPassword?: string): string {
  const url = new URL(owner);
  if (applicationPassword) Object.assign(url, { username: APPLICATION_ROLE, password: applicationPassword });
  // `require` cifra sem conferir com quem está falando. E o driver não conhece `channel_binding`.
  url.search = "?sslmode=verify-full";
  return url.href;
}
