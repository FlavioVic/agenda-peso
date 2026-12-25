import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import { expect, test } from "vitest";
import { APPLICATION_GRANTS } from "@/infrastructure/postgres/grants";
import { migrateDatabase } from "@/infrastructure/postgres/migrate";
import * as schema from "@/infrastructure/postgres/schema";
import journal from "../../../drizzle/meta/_journal.json";
import { APPLICATION_ROLE, prepareTestDatabase } from "../repositories/database";

const { owner, ownerUrl } = prepareTestDatabase();

const readGrants = async () => {
  const rows = await owner<{ table: string; command: string }[]>`
    select relname as table, lower(privilege_type) as command
      from pg_class, aclexplode(relacl)
     where relnamespace = 'public'::regnamespace and relkind = 'r' and grantee = ${APPLICATION_ROLE}::regrole`;
  const grants: Record<string, string[]> = {};
  for (const { table, command } of rows) (grants[table] ??= []).push(command);
  return grants;
};
const sorted = (grants: Record<string, string[]>) =>
  Object.fromEntries(Object.entries(grants).map(([table, commands]) => [table, commands.toSorted()]));

test("a aplicação pode exatamente o que está escrito, em todas as tabelas", async () => {
  expect(sorted(await readGrants())).toEqual(sorted(APPLICATION_GRANTS));
  const tables = await owner<{ name: string }[]>`select tablename as name from pg_tables where schemaname = 'public'`;
  expect(tables.map(({ name }) => name).sort()).toEqual(Object.keys(APPLICATION_GRANTS).sort());
});

test("migrar de novo não muda nada e tira permissão dada à mão", async () => {
  const before = await readGrants();
  await owner.unsafe(`grant update, delete, truncate on audit_log to ${APPLICATION_ROLE}`);
  await migrateDatabase(ownerUrl, APPLICATION_ROLE);
  expect(sorted(await readGrants())).toEqual(sorted(before));
});

test("o papel da aplicação não manda em nada: sem superusuário, sem criar banco, sem herdar o dono", async () => {
  const [role] = await owner`
    select rolsuper, rolcreatedb, rolcreaterole, rolbypassrls, pg_has_role(oid, 'agenda_peso', 'member') as owns
      from pg_roles where rolname = ${APPLICATION_ROLE}`;
  expect(role).toEqual({ rolsuper: false, rolcreatedb: false, rolcreaterole: false, rolbypassrls: false, owns: false });
});

test("a aplicação pode pedir a limpeza, mas não apagar um paciente", async () => {
  const [can] = await owner`
    select has_function_privilege(${APPLICATION_ROLE}, 'purge_expired(timestamptz)', 'execute') as purge,
           has_function_privilege(${APPLICATION_ROLE}, 'erase_patient(uuid, text)', 'execute') as erase,
           has_function_privilege(${APPLICATION_ROLE}, 'forget_patients(uuid[], timestamptz)', 'execute') as forget`;
  expect(can).toEqual({ purge: true, erase: false, forget: false });
});

test("o esquema em TypeScript e as migrações dizem a mesma coisa", async () => {
  const last = String(journal.entries.length - 1).padStart(4, "0");
  const { default: snapshot } = await import(`../../../drizzle/meta/${last}_snapshot.json`);
  const pending = await generateMigration(snapshot, generateDrizzleJson(schema, snapshot.id));
  expect(pending).toEqual([]);
});
