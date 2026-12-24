import { type AnyColumn, sql } from "drizzle-orm";
import { bigint, check, customType, integer, text, uuid } from "drizzle-orm/pg-core";

/** Momento exato. Sai do banco já no formato de `Date.toISOString()`, que é o que o domínio compara. */
export const instant = customType<{ data: string; driverData: string }>({
  dataType: () => "timestamp (3) with time zone",
  fromDriver: (value) => new Date(value).toISOString(),
});

/** Hash de 32 bytes: em hexadecimal no código, em bytes no banco. */
export const digest = customType<{ data: string; driverData: Buffer }>({
  dataType: () => "bytea",
  fromDriver: (value) => value.toString("hex"),
  toDriver: (value) => Buffer.from(value, "hex"),
});

/** Texto cifrado: em base64 na porta `Cipher`, em bytes no banco. */
export const sealed = customType<{ data: string; driverData: Buffer }>({
  dataType: () => "bytea",
  fromDriver: (value) => value.toString("base64"),
  toDriver: (value) => Buffer.from(value, "base64"),
});

/** Tudo o que é cifrado anda com o nome da chave, para a troca de chave saber o que falta. */
export const sealedColumns = () => ({ keyId: text("key_id").notNull(), sealed: sealed("sealed").notNull() });

/** Desempata o que aconteceu no mesmo milissegundo. */
export const insertionOrder = () => bigint("insertion_order", { mode: "number" }).generatedAlwaysAsIdentity();

export const professionalId = () => uuid("professional_id").notNull();

export const periodColumns = () => ({
  startMinute: integer("start_minute").notNull(),
  endMinute: integer("end_minute").notNull(),
});

export const isPeriod = (name: string, { startMinute, endMinute }: { startMinute: AnyColumn; endMinute: AnyColumn }) =>
  check(name, sql`0 <= ${startMinute} and ${startMinute} < ${endMinute} and ${endMinute} <= 1440`);

export const isDigest = (name: string, column: AnyColumn) => check(name, sql`octet_length(${column}) = 32`);
