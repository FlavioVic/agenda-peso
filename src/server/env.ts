import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(32, "use pelo menos 32 caracteres"),
  INTAKE_ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i, "use 32 bytes em hexadecimal"),
  PROFESSIONAL_PASSWORD_HASH: z.string().regex(/^[0-9a-f]{32}:[0-9a-f]{128}$/, "gere com npm run auth:hash"),
  APP_URL: z.url(),
  PROFESSIONAL_EMAIL: z.email(),
});

type Env = z.infer<typeof schema>;

/** Lê uma variável só quando ela é usada, para o build não depender de segredos. */
export function env<K extends keyof Env>(key: K): Env[K] {
  const result = schema.shape[key].safeParse(process.env[key]);
  if (!result.success) throw new Error(`Variável ${key} inválida: ${result.error.issues[0]?.message}`);
  return result.data as Env[K];
}
