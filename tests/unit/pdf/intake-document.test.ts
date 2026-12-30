import { beforeAll, describe, expect, it } from "vitest";
import type { IntakeDocumentInput } from "@/application/ports";
import { fullDate } from "@/content/format";
import { pdf } from "@/content/pdf";
import { type FieldId, FIELDS } from "@/domain/intake/fields";
import { intakeDocument } from "@/infrastructure/pdf";
import { readPdf } from "./read-pdf";
import { samples } from "./samples";

type Name = keyof typeof samples;
const names = Object.keys(samples) as Name[];
const files = new Map<Name, { size: number } & ReturnType<typeof readPdf>>();
const opened = (name: Name) => files.get(name) ?? expect.fail(name);

/** A quebra de linha come o espaço: a comparação é letra a letra. */
const letters = (text: string) => text.replace(/\s/g, "");

/** Tudo o que o relatório diz, na ordem em que a folha tem que dizer. */
function expectedOrder({ report }: IntakeDocumentInput): string[] {
  const section = (id: string) =>
    report.sections
      .filter((candidate) => candidate.id === id)
      .flatMap(({ title, rows, unanswered }) => [
        title,
        ...rows.filter(({ value }) => value !== "Sim").map(({ value }) => value ?? pdf.notAnswered),
        ...(unanswered.length > 0 ? [pdf.unanswered(unanswered)] : []),
      ]);
  const goal = report.sections
    .filter(({ id }) => id === "goal")
    .flatMap(({ rows, unanswered }) => [
      ...rows
        // A opção "outro" dá lugar ao que a pessoa escreveu, na mesma frase.
        .filter(({ fieldId }) => fieldId !== "otherGoal")
        .flatMap(({ label, value }) => [label, value?.replace(/outro$/i, "") ?? pdf.notAnswered]),
      ...(unanswered.length > 0 ? [pdf.unanswered(unanswered)] : []),
    ]);
  return [
    ...report.alerts.flatMap(({ title, detail }) => [title, detail]),
    ...goal,
    ...section("health"),
    ...report.figures.flatMap(({ label, value }) => [label, value ?? ""]),
    ...section("day"),
    ...section("routine"),
    ...report.topics.map(({ text }) => text),
    ...report.changes.map(({ label }) => label),
    pdf.notes,
  ];
}

/** A completa, com uma resposta trocada. */
async function rendered(
  fieldId: FieldId,
  change: (value: string | null) => string,
  visit: Partial<IntakeDocumentInput> = {},
) {
  const input = { ...samples.completa, ...visit };
  const sections = input.report.sections.map((section) => ({
    ...section,
    rows: section.rows.map((row) => (row.fieldId === fieldId ? { ...row, value: change(row.value) } : row)),
  }));
  return readPdf(await intakeDocument.render({ ...input, report: { ...input.report, sections } }));
}

beforeAll(async () => {
  for (const name of names) {
    const bytes = await intakeDocument.render(samples[name]);
    files.set(name, { size: bytes.length, ...readPdf(bytes) });
  }
}, 30_000);

describe.each(names)("anamnese %s", (name) => {
  const { patientName, day, report } = samples[name];

  it("traz o relatório inteiro, na ordem de leitura", () => {
    const text = letters(opened(name).text);
    let from = 0;
    for (const expected of expectedOrder(samples[name])) {
      // Entre uma folha e outra entra o rodapé: de um texto partido, confere o começo.
      const start = letters(expected).slice(0, 60);
      const found = text.indexOf(start, from);
      expect(found, expected).toBeGreaterThanOrEqual(from);
      from = found + start.length;
    }
  });

  it("identifica o paciente, o dia e a página em cada folha", () => {
    const { pages } = opened(name);
    pages.forEach((page, index) => {
      expect(letters(page)).toContain(letters(`${patientName}, ${fullDate(day)}`));
      expect(letters(page)).toContain(letters(pdf.page(index + 1, pages.length)));
    });
  });

  it("não põe o nome do paciente nas propriedades do arquivo", () => {
    const { raw } = opened(name);
    expect(raw).toContain("/Lang (pt-BR)");
    expect(raw).toMatch(/\(Anamnese\)/);
    expect(raw).not.toContain(patientName);
  });

  it("fica abaixo de 120 KB", () => {
    expect(opened(name).size).toBeLessThan(120 * 1024);
  });

  it("diz a versão e nenhum texto vazio", () => {
    const { text } = opened(name);
    expect(letters(text)).toContain(letters(pdf.version(report.version)));
    expect(text).not.toMatch(/undefined|null|NaN/);
  });
});

describe("folhas", () => {
  it("a mínima cabe em uma, e a completa em duas", () => {
    expect(opened("minima").pages).toHaveLength(1);
    for (const name of ["completa", "retorno", "menor", "corrigida", "sem-atencao"] as const) {
      expect(opened(name).pages, name).toHaveLength(2);
    }
  });

  it("a primeira se lê e a segunda se escreve", () => {
    for (const name of ["completa", "retorno", "menor", "corrigida", "sem-atencao"] as const) {
      const [first = "", second = ""] = opened(name).pages;
      expect(letters(first), name).toContain(letters("Um dia comum"));
      expect(letters(first), name).toContain("Rotina");
      expect(letters(second).startsWith(letters(pdf.topics)), name).toBe(true);
    }
  });

  it("sem espaço para tudo, o dia comum fica na primeira e a rotina passa inteira", async () => {
    const more = "\nVitamina D 2.000 UI por semana\nMagnésio à noite";
    const { pages } = await rendered("medications", (value) => value + more);
    const [first = "", second = ""] = pages.map(letters);
    expect(pages).toHaveLength(2);
    expect(first).toContain(letters("Lanche ou o que sobrou do almoço"));
    expect(second.startsWith(letters("Rotina O que atrapalha"))).toBe(true);
  });

  it("dia comum comprido passa para a lista, sem perder nada", async () => {
    const { text } = await rendered("lunch", () => `${"Arroz e feijão. ".repeat(20)}Goiabada`);
    expect(letters(text)).toContain("Goiabada");
  });

  it("texto no limite não deixa folha quase vazia no meio", () => {
    const { pages } = opened("textos-longos");
    for (const page of pages.slice(0, -1)) expect(page.length).toBeGreaterThan(900);
  });
});

describe("folha que começa no meio de um assunto", () => {
  it("diz de novo qual é", () => {
    const { report } = samples["textos-longos"];
    const goal = [FIELDS.goals.label, FIELDS.message.label];
    const subjects = [...goal, ...report.sections.map(({ title }) => title), pdf.figures, pdf.topics, pdf.changes].map(
      letters,
    );
    const [, ...following] = opened("textos-longos").pages;
    for (const page of following) {
      const start = letters(page);
      expect(subjects.some((subject) => start.startsWith(subject))).toBe(true);
    }
  });

  it("não repete na folha em que o assunto começou", () => {
    const { text } = opened("corrigida");
    const subjects = samples.corrigida.report.sections.filter(({ id }) => id !== "goal").map(({ title }) => title);
    // Os dois últimos ocupam duas linhas na margem: nenhuma pode sumir.
    for (const subject of [...subjects, pdf.topics, pdf.changes])
      expect(letters(text).split(letters(subject)), subject).toHaveLength(2);
  });
});

describe("o que não pode se perder", () => {
  it("o responsável aparece ao lado da idade, e só no menor", () => {
    expect(letters(opened("menor").text)).toContain(letters("16 anos Responsável: Regina Moura Tavares"));
    expect(opened("completa").text).not.toContain("Responsável");
  });

  it("o que era crítico vem com a palavra, e não só com a tinta", () => {
    expect(letters(opened("retorno").text)).toContain(letters(`${pdf.critical} Usa remédio que pode baixar demais`));
    expect(opened("sem-atencao").text).toContain(pdf.noAlerts);
  });

  it("o outro objetivo vem na mesma frase", () => {
    const { text } = opened("completa");
    expect(letters(text)).toContain(letters("ter mais disposição e “aprender a montar marmita”"));
    expect(letters(text)).not.toContain(letters(FIELDS.otherGoal.label));
  });

  it("só o outro objetivo aparece com as palavras da pessoa", async () => {
    const { text } = await rendered("goals", () => "Outro");
    expect(letters(text)).toContain(letters("Objetivo “Aprender a montar marmita”"));
  });

  it("o que mudou diz antes e agora", () => {
    const text = letters(opened("corrigida").text);
    expect(text).toContain(letters("antes não, agora não sabe"));
    expect(text).toContain(letters("agora “Ácido fólico; Sulfato ferroso 40 mg, começou esta semana”"));
  });

  it("palavra sem fim e nome no limite não quebram a folha", async () => {
    const patientName = "Mariana ".repeat(15).trim();
    const { text } = await rendered("message", () => "a".repeat(1000), { patientName });
    expect(letters(text).match(/a{6,}/g)?.join("").length).toBe(1000);
    expect(letters(text)).toContain("Página1de2");
  });

  it("mil quebras de linha viram folhas, e não um corte", async () => {
    const value = Array.from({ length: 250 }, (_, index) => `x${index}`).join("\n");
    const { text } = await rendered("medications", () => value);
    expect(letters(text)).toContain("x249");
  });

  it("o mesmo relatório gera sempre o mesmo arquivo", async () => {
    const [first, second] = [await intakeDocument.render(samples.minima), await intakeDocument.render(samples.minima)];
    expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true);
  });
});

describe("a ficha inteira", () => {
  const visit = { start: 600, kind: "return", mode: "in_person", status: "completed", hasAnswers: true } as const;
  const visits = Array.from({ length: 14 }, (_, index) => ({
    ...visit,
    day: `2027-${String(12 - Math.floor(index / 2)).padStart(2, "0")}-${index % 2 ? "05" : "20"}`,
    note: `Anotação ${index} 🙂 ${"come tarde ".repeat(20)}`,
    agreement: [`Combinado ${index}`],
  }));
  const measurements = [
    { measureId: "weight", day: "2027-01-05", value: 71.4, method: "Balança" },
    { measureId: "waist", day: "2027-01-05", value: 80, method: null },
  ];
  const record = { patientName: "Joel Pires", phone: "11900000003", day: "2027-12-30", visits, measurements };

  it("traz cada consulta com o que foi escrito, as medidas e o número da folha", async () => {
    const { pages, text, raw } = readPdf(await intakeDocument.renderRecord(record));
    const all = letters(text);
    for (const index of visits.keys()) {
      expect(all).toContain(letters(`Anotação ${index} come`));
      expect(all).toContain(letters(`Combinado ${index}`));
    }
    expect(all).toContain(letters("Peso: 71,4 kg (Balança)"));
    expect(all).toContain(letters("Cintura: 80,0 cm"));
    expect(all).toContain(letters(pdf.page(1, pages.length)));
    expect(pages.length).toBeGreaterThan(1);
    expect(raw).not.toContain("Joel");
  }, 30_000);

  it("de quem ainda não tem nada, é uma folha com o nome", async () => {
    const { pages, text } = readPdf(await intakeDocument.renderRecord({ ...record, visits: [], measurements: [] }));
    expect(pages).toHaveLength(1);
    expect(letters(text)).toContain("JoelPires");
  });
});
