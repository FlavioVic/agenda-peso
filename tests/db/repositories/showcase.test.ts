import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { describe, expect, it } from "vitest";
import { DEMO_ACCESS } from "@/fixtures";
import { openDatabase } from "@/infrastructure/postgres";
import { ensureApplicationRole } from "@/infrastructure/postgres/grants";
import { renewShowcase } from "@/infrastructure/postgres/showcase";
import { createPasswordHasher } from "@/infrastructure/security/password-hasher";
import { cipher, prepareTestDatabase } from "./database";

const { ownerUrl, owner } = prepareTestDatabase();
const real = prepareTestDatabase();
const NOW = "2027-01-14T12:00:00.000Z";
const PASSWORD = "senha que só este site tem";
const renew = (now: string, url = ownerUrl) => renewShowcase({ ownerUrl: url, cipher, staffPassword: PASSWORD, now });
const count = async (table: string) =>
  (await owner<{ total: number }[]>`select count(*)::int as total from ${owner(table)}`)[0]!.total;

describe("a vitrine", { timeout: 60_000 }, () => {
  it("planta o consultório fictício num banco vazio, com a senha do ambiente e não a do repositório", async () => {
    await renew("2027-01-12T12:00:00.000Z");
    const [account] = await owner<{ hash: string }[]>`select password_hash as hash from professionals`;
    const hasher = createPasswordHasher();
    expect(await hasher.verify(PASSWORD, account!.hash)).toBe(true);
    expect(await hasher.verify(DEMO_ACCESS.staff.password, account!.hash)).toBe(false);
  });

  it("no dia seguinte some o que os visitantes deixaram, e a agenda volta para perto de hoje", async () => {
    const before = { patients: await count("patients"), trail: await count("audit_log") };
    await owner`insert into patients (id, professional_id, name, phone, key, created_at)
      values (${randomUUID()}, (select id from professionals), 'Visitante', '11999998888', 'visitante', now())`;
    await owner`update settings set professional_name = 'Outra pessoa', professional_crn = 'CRN-9 12345'`;

    await renew("2027-01-13T12:00:00.000Z");
    expect(await owner`select 1 from patients where name = 'Visitante'`).toHaveLength(0);
    expect(await count("patients")).toBe(before.patients);
    expect(await count("audit_log")).toBeGreaterThan(0);
    const [{ name }] = (await owner`select professional_name as name from settings`) as [{ name: string }];
    expect(name).toBe("Marina Lopes");
    const [{ last }] = (await owner`select max(day)::text as last from appointments`) as [{ last: string }];
    expect(last > "2027-01-13").toBe(true);
  });

  it("subir uma versão nova não apaga o que um visitante deixou", async () => {
    await owner`update settings set city = 'Cidade do visitante'`;
    await renewShowcase({ ownerUrl, cipher, staffPassword: PASSWORD, now: NOW, onlyIfEmpty: true });
    expect(await owner`select 1 from settings where city = 'Cidade do visitante'`).toHaveLength(1);
  });

  it("a trilha volta a recusar mudança depois da troca", async () => {
    await expect(owner`delete from audit_log`).rejects.toThrow();
  });
});

it("não entra em banco com paciente de verdade", async () => {
  const { unitOfWork } = await real.createPractice();
  await unitOfWork.run(({ patients }) =>
    patients.findOrAdd({
      id: randomUUID(),
      name: "Paciente de verdade",
      phone: "11999998888",
      key: "verdade",
      createdAt: NOW,
    }),
  );
  await expect(renew(NOW, real.ownerUrl)).rejects.toThrow("consultório de verdade");
  expect(await real.owner`select 1 from patients`).toHaveLength(1);
});

it("o papel da aplicação nasce com senha, e rodar de novo troca a senha", async () => {
  const role = `papel_${randomUUID().slice(0, 8)}`;
  const db = openDatabase(process.env.TEST_DATABASE_URL!, { max: 1 });
  const enter = async (password: string) => {
    const url = Object.assign(new URL(process.env.TEST_DATABASE_URL!), { username: role, password });
    const sql = postgres(url.href, { max: 1, onnotice: () => {} });
    try {
      return (await sql`select current_user as name`)[0]!.name as string;
    } finally {
      await sql.end();
    }
  };
  try {
    await ensureApplicationRole(db, role, "primeira-senha-do-papel-1");
    expect(await enter("primeira-senha-do-papel-1")).toBe(role);
    await ensureApplicationRole(db, role, "segunda-senha-do-papel-2");
    await expect(enter("primeira-senha-do-papel-1")).rejects.toThrow();
  } finally {
    await db.execute(`drop role if exists ${role}`);
    await db.$client.end();
  }
});
