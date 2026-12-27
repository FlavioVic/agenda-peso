import { sql } from "drizzle-orm";
import { createClinic, plantClinic } from "@/fixtures";
import type { Cipher } from "@/application/ports";
import { createPasswordHasher } from "@/infrastructure/security/password-hasher";
import { tokenService } from "@/infrastructure/security/token-service";
import { openDatabase, type Transaction } from "./client";
import { ensureProfessional } from "./maintenance";
import { createUnitOfWork } from "./unit-of-work";

/** O que sobra quando a vitrine é esvaziada. O resto volta com o consultório fictício. */
const KEPT = ["professionals", "settings", "services", "working_hours"];
/** Nem o dono apaga estas duas. Na vitrine a recusa sai do caminho e volta na mesma transação. */
const PROTECTED = ["audit_log", "intake_versions"];

interface Showcase {
  ownerUrl: string;
  cipher: Cipher;
  staffPassword: string;
  now: string;
  /** Subir uma versão nova não pode apagar o que um visitante está preenchendo. */
  onlyIfEmpty?: boolean;
}

/**
 * O site aberto para quem quer conhecer o produto: joga fora o que os visitantes escreveram e replanta o consultório
 * fictício em volta de hoje. Só mexe em banco vazio ou que já era vitrine.
 */
export async function renewShowcase({ ownerUrl, cipher, staffPassword, now, onlyIfEmpty }: Showcase): Promise<void> {
  const db = openDatabase(ownerUrl, { max: 1, hasTimeLimit: false });
  try {
    const { id: professionalId } = await ensureProfessional(db);
    const isReady = await db.transaction(async (tx) => {
      const found = await inspect(tx, now);
      if (found === "real") throw new Error("Este banco tem consultório de verdade. A vitrine não entra aqui.");
      if (onlyIfEmpty && found === "showcase") return true;
      await empty(tx);
      return false;
    });
    if (isReady) return;
    const hasher = createPasswordHasher();
    // A senha dos dados fictícios está no repositório. A do site no ar vem do ambiente.
    const passwords = { ...hasher, hash: () => hasher.hash(staffPassword) };
    const unitOfWork = createUnitOfWork(db, { professionalId, cipher });
    await plantClinic({ unitOfWork, tokens: tokenService, passwords }, createClinic(now));
  } finally {
    await db.$client.end();
  }
}

/** Pelo paciente inventado, e não pelos ajustes: quem entra no painel pode mudar nome e CRN. */
async function inspect(tx: Transaction, now: string): Promise<"showcase" | "empty" | "real"> {
  const [invented] = createClinic(now).patients;
  const [found] = await tx.execute<{ fictitious: boolean; empty: boolean }>(sql`
    select exists (select from patients where id = ${invented!.id}) as fictitious,
           not exists (select from patients)
             and not exists (select from professionals where password_hash is not null) as empty`);
  if (found!.fictitious) return "showcase";
  return found!.empty ? "empty" : "real";
}

async function empty(tx: Transaction): Promise<void> {
  const tables = await tx.execute<{ name: string }>(sql`
    select tablename as name from pg_tables where schemaname = 'public' and tablename not in ${KEPT}`);
  const names = sql.join(
    tables.map(({ name }) => sql.identifier(name)),
    sql`, `,
  );
  for (const table of PROTECTED) await tx.execute(sql`alter table ${sql.identifier(table)} disable trigger user`);
  await tx.execute(sql`truncate ${names}`);
  for (const table of PROTECTED) await tx.execute(sql`alter table ${sql.identifier(table)} enable trigger user`);
  await tx.execute(sql`
    update professionals set password_hash = null, totp_secret = null, totp_key_id = null, pending_totp_secret = null,
      pending_totp_key_id = null, last_totp_step = null`);
}
