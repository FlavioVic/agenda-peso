import { describe, expect, test } from "vitest";
import { type KeptRecord, keepingOf } from "@/domain/patient/retention";
import { instantOf } from "@/domain/scheduling/time";

const NOW = instantOf({ day: "2027-03-15", start: 540 });
const keeping = (record: Partial<KeptRecord>) => keepingOf({ visits: [], written: [], measured: [], ...record }, NOW);
const visit = (day: string, status: KeptRecord["visits"][number]["status"]) => ({ day, start: 600, status });

describe("apagar o cadastro", () => {
  test("quem nunca foi atendido pode sair hoje, com consulta marcada ou não", () => {
    expect(keeping({})).toEqual({ status: "free" });
    const visits = [visit("2027-04-01", "confirmed"), visit("2027-01-01", "cancelled"), visit("2027-01-02", "no_show")];
    expect(keeping({ visits })).toEqual({ status: "free" });
  });

  test.each<[string, Partial<KeptRecord>]>([
    ["consulta atendida", { visits: [visit("2026-02-10", "completed")] }],
    ["anotação ou combinado", { written: ["2026-02-10T15:00:00.000Z"] }],
    ["medida", { measured: ["2026-02-10"] }],
  ])("%s: fica 20 anos", (_, record) => {
    expect(keeping(record)).toEqual({ status: "kept_record", until: "2046-02-10" });
  });

  test("conta do último registro, e passado o prazo pode sair", () => {
    const visits = [visit("2001-05-01", "completed"), visit("2007-03-15", "completed")];
    expect(keeping({ visits })).toEqual({ status: "kept_record", until: "2027-03-15" });
    expect(keeping({ visits, measured: ["2007-03-14"] })).toMatchObject({ until: "2027-03-15" });
    expect(keeping({ visits: visits.slice(0, 1) })).toEqual({ status: "free" });
  });

  test("consulta que passou sem Veio nem Faltou pode ter acontecido", () => {
    expect(keeping({ visits: [visit("2027-03-14", "confirmed")] })).toEqual({ status: "unresolved_visit" });
  });
});
