import { sql } from "drizzle-orm";
import type { Cipher } from "@/application/ports";
import type { Database } from "./client";
import { sealedAt } from "./sealing";

interface Place {
  table: string;
  id: string;
  /** Coluna que entra no contexto da cifra. Nula quando a linha não tem versão. */
  version: string | null;
  sealed: string;
  keyId: string;
  context: (id: string, version: number) => ReturnType<typeof sealedAt.note>;
}

const byAppointment = { id: "appointment_id", sealed: "sealed", keyId: "key_id" };

/** Todos os textos cifrados do banco. Coluna cifrada nova entra aqui, ou a chave antiga nunca poderá sair. */
export const SEALED_PLACES: Place[] = [
  { ...byAppointment, table: "intake_versions", version: "version", context: sealedAt.intake },
  { ...byAppointment, table: "intake_summaries", version: "version", context: sealedAt.summary },
  { ...byAppointment, table: "intake_drafts", version: "revision", context: sealedAt.draft },
  { ...byAppointment, table: "notes", version: "revision", context: sealedAt.note },
  { ...byAppointment, table: "agreements", version: "revision", context: sealedAt.agreement },
  { ...byAppointment, table: "measurements", id: "id", version: null, context: sealedAt.measurement },
  {
    table: "professionals",
    id: "id",
    version: null,
    sealed: "totp_secret",
    keyId: "totp_key_id",
    context: sealedAt.totpSecret,
  },
  {
    table: "professionals",
    id: "id",
    version: null,
    sealed: "pending_totp_secret",
    keyId: "pending_totp_key_id",
    context: sealedAt.pendingTotpSecret,
  },
];

/**
 * Passa até `limit` textos para a chave `keyId`, que tem de ser a que o `cipher` usa para fechar, e devolve
 * quantos encontrou fora dela. Repita até dar zero. Só com o papel dono do banco, e com o produto no ar.
 */
export async function resealBatch(db: Database, cipher: Cipher, keyId: string, limit: number): Promise<number> {
  let found = 0;
  for (const place of SEALED_PLACES) {
    if (found >= limit) break;
    const table = sql.identifier(place.table);
    const [id, sealed, key] = [place.id, place.sealed, place.keyId].map((column) => sql.identifier(column));
    const version = place.version ? sql.identifier(place.version) : sql`1`;
    const rows = await db.execute<{ id: string; version: number; sealed: Buffer; key: string }>(
      sql`select ${id} as id, ${version} as version, ${sealed} as sealed, ${key} as key
            from ${table} where ${key} <> ${keyId} limit ${limit - found}`,
    );
    for (const row of rows) {
      const context = place.context(row.id, row.version);
      const text = await cipher.open({ keyId: row.key, data: row.sealed.toString("base64") }, context);
      const renewed = await cipher.seal(text, context);
      // Se alguém gravou por cima neste meio-tempo, o texto já está na chave nova e a linha não é tocada.
      await db.execute(
        sql`update ${table} set ${sealed} = decode(${renewed.data}, 'base64'), ${key} = ${renewed.keyId}
             where ${id} = ${row.id} and ${version} = ${row.version} and ${key} = ${row.key}
               and ${sealed} = decode(${row.sealed.toString("base64")}, 'base64')`,
      );
    }
    found += rows.length;
  }
  return found;
}
