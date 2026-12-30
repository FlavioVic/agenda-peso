import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, test } from "vitest";
import type { MeasureSeries, NoticeView, PatientView, StaffGateway } from "@/application/contracts";
import { addDays, instantOf } from "@/domain/scheduling/time";
import { ClockProvider, GatewayProvider, NavigationProvider, paths, type Path } from "@/features/shell";
import { NoticesScreen } from "@/features/staff/notices";
import { groupNotices, turnOf } from "@/features/staff/notices/line-up";
import { PatientScreen, PatientsScreen } from "@/features/staff/patients";
import { createClinic, plantClinic } from "@/fixtures";
import { memoryBackend } from "../application/memory-world";
import { createTestClock, createWorld } from "../application/world";

const NOW = instantOf({ day: "2027-01-12", start: 9 * 60 });

let gateway: StaffGateway;
beforeAll(async () => {
  const clock = createTestClock();
  clock.set(NOW);
  const world = await createWorld(memoryBackend(clock), clock);
  await plantClinic(world.deps, createClinic(NOW));
  ({ gateway } = await world.staff());
});

function show(path: Path, screen: ReactNode) {
  const nothing = () => {};
  const navigation = {
    path,
    href: (to: Path) => to,
    push: nothing,
    replace: nothing,
    back: nothing,
    refresh: nothing,
    prefetch: nothing,
  };
  return renderToStaticMarkup(
    <ClockProvider initial={NOW} read={() => Date.parse(NOW)}>
      <GatewayProvider gateways={{ staff: gateway }}>
        <NavigationProvider navigation={navigation}>{screen}</NavigationProvider>
      </GatewayProvider>
    </ClockProvider>,
  ).replaceAll("\u00a0", " ");
}
const read = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("a ficha", () => {
  let joel: PatientView;
  beforeAll(async () => {
    const [found] = await gateway.patients("joel");
    joel = (await gateway.patient(found!.id))!;
  });
  const page = (change: Partial<PatientView> = {}) =>
    show(paths.patient(joel.id), <PatientScreen initial={{ ...joel, ...change }} />);
  const withWeights = (amount: number): MeasureSeries[] =>
    joel.measures.map((series) => ({
      ...series,
      points:
        series.id === "weight"
          ? Array.from({ length: amount }, (_, index) => ({
              id: `p${index}`,
              day: addDays("2025-01-01", index * 9),
              value: 80 + (index % 7),
              method: null,
            }))
          : [],
    }));

  test("a próxima consulta vem antes das medidas, e as medidas antes da história", () => {
    const text = read(page());
    const places = ["Joel", "Próxima consulta", "Abrir consulta", "Medidas", "Consultas"].map((word) =>
      text.indexOf(word),
    );
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });

  test.each([0, 1, 2, 3, 8, 60])(
    "%i medidas: a tabela sempre que há uma, e o desenho só a partir de três",
    (amount) => {
      const html = page({ measures: withWeights(amount) });
      expect(html.includes('role="table"')).toBe(amount > 0);
      expect(html.includes('role="slider"')).toBe(amount >= 3);
      expect(html.includes("Nenhuma medida ainda.")).toBe(amount === 0);
      expect(html.includes("Ler tudo")).toBe(amount > 8);
    },
  );

  test("na história, medidas numa frase só e respostas sem número de versão", () => {
    const text = read(page());
    expect(text).toMatch(/Peso \d+,\d kg, cintura \d+,\d cm/);
    expect(text).toMatch(/Respostas de \d+º? de [a-zç]+/);
    expect(text).not.toContain("versão");
  });

  test("nenhuma palavra diz se a medida é boa ou ruim", () => {
    expect(read(page())).not.toMatch(
      /perdeu|ganhou|emagre|engord|meta|ideal|aument|diminu|subiu|desceu|melhor(ou)? de/i,
    );
  });

  test("mesmo WhatsApp leva à outra ficha", () => {
    const html = page({ samePhone: [{ id: "lia", name: "Lia" }] });
    expect(html).toContain(`href="${paths.patient("lia")}"`);
    expect(read(html)).toContain("Mesmo WhatsApp: Lia");
  });
});

test("a lista mostra todos, sem página, e a vazia diz por quê", async () => {
  const everyone = await gateway.patients("");
  const html = show(paths.patients, <PatientsScreen initial={everyone} />);
  expect(html.match(/<li/g)).toHaveLength(everyone.length);
  expect(read(show(paths.patients, <PatientsScreen initial={[]} />))).toContain("Nenhum paciente ainda.");
});

const byHand = (notices: NoticeView[]) => ({ notices, sending: { mode: "manual" as const, sent: [] } });

describe("os avisos", () => {
  let queue: NoticeView[];
  beforeAll(async () => {
    queue = await gateway.notices();
  });

  test("em três grupos, na ordem em que vencem", () => {
    expect(groupNotices(queue).map(({ urgency }) => urgency)).toEqual(["overdue", "today", "later"]);
    expect(groupNotices(queue).flatMap(({ items }) => items)).toEqual(queue);
  });

  test("a vez é de quem foi escolhido ou do primeiro que vence; o de depois não se oferece sozinho", () => {
    const later = queue.filter(({ urgency }) => urgency === "later");
    expect(turnOf(queue, null)).toBe(queue[0]);
    expect(turnOf(queue, later[0]!.id)).toBe(later[0]);
    expect(turnOf(later, null)).toBeNull();
    expect(turnOf(queue, "já saiu")).toBe(queue[0]);
  });

  test("aviso que já foi aberto pergunta se mandou, e nunca afirma", () => {
    const [first] = queue;
    const asking = read(show(paths.notices, <NoticesScreen initial={byHand([{ ...first!, status: "prepared" }])} />));
    expect(asking).toContain("Mandou?");
    expect(asking).toContain("Ainda não");
    const ready = read(show(paths.notices, <NoticesScreen initial={byHand([{ ...first!, status: "pending" }])} />));
    expect(ready).toContain("Abrir no WhatsApp");
    expect(ready).not.toMatch(/Mandou|Mandei|enviad/);
  });

  test("fila vazia", () => {
    expect(read(show(paths.notices, <NoticesScreen initial={byHand([])} />))).toContain("Nenhum aviso para mandar.");
  });
});
