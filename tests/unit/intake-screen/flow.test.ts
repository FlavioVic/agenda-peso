import { describe, expect, test } from "vitest";
import type { Answers } from "@/application/contracts";
import { nextPlace, type Place, previousPlace, questionAt, type QuestionPlace, startAt } from "@/features/intake/flow";

const inPerson = { mode: "in_person", today: "2027-03-10" } as const;
const online = { mode: "online", today: "2027-03-10" } as const;
const accepted = { version: "1", acceptedAt: "2027-03-10T12:00:00.000Z" };

function walk(answers: Answers, context: typeof inPerson | typeof online) {
  const seen: string[] = [];
  let place: Place | null = questionAt("goals");
  while (place?.view === "question") {
    seen.push(place.step === 2 ? `${place.screen}/2` : place.screen);
    place = nextPlace(place, answers, context);
  }
  return seen;
}

test("são 11 perguntas no presencial e 12 no on-line, que é onde se pergunta peso e altura", () => {
  expect(walk({}, inPerson)).toHaveLength(11);
  expect(walk({}, online)).toHaveLength(12);
  expect(walk({}, online)).toContain("measures");
});

test("o que a pessoa sente é um segundo passo da mesma pergunta, e só para quem tem alergia ou dúvida", () => {
  expect(walk({ allergy: "yes" }, inPerson)).toContain("allergy/2");
  expect(walk({ allergy: "unsure" }, inPerson)).toContain("allergy/2");
  expect(walk({ allergy: "no" }, inPerson)).not.toContain("allergy/2");
});

test("voltar refaz o caminho inteiro ao contrário e para na primeira pergunta", () => {
  const answers = { allergy: "yes" };
  const back: string[] = [];
  let place: Place | null = questionAt("message");
  while (place?.view === "question") {
    back.push(place.step === 2 ? `${place.screen}/2` : place.screen);
    place = previousPlace(place, answers, online);
  }
  expect(back.reverse()).toEqual(walk(answers, online));
});

describe("abrir", () => {
  const start = (screenId: QuestionPlace["screen"] | null, context: typeof inPerson | typeof online = inPerson) =>
    startAt({ consent: accepted, status: "draft", screenId }, context);

  test("sem aceite, nada antes dele", () => {
    const consent = { version: "2", acceptedAt: null };
    expect(startAt({ consent, status: "sent", screenId: null }, inPerson)).toEqual({ view: "consent" });
  });

  test("volta para onde parou", () => {
    expect(start("sleep")).toEqual(questionAt("sleep"));
    expect(start(null)).toEqual(questionAt("goals"));
  });

  test("a pergunta que saiu quando a consulta virou presencial leva para a seguinte", () => {
    expect(start("measures")).toEqual(questionAt("conditions"));
    expect(start("measures", online)).toEqual(questionAt("measures"));
  });

  test("quem já mandou encontra a lista", () => {
    expect(startAt({ consent: accepted, status: "sent", screenId: null }, inPerson)).toEqual({ view: "review" });
  });
});

test("corrigir uma resposta volta para a lista, dos dois lados", () => {
  expect(nextPlace(questionAt("sleep", 1, true), {}, inPerson)).toEqual({ view: "review" });
  expect(previousPlace(questionAt("sleep", 1, true), {}, inPerson)).toEqual({ view: "review" });
  expect(nextPlace(questionAt("allergy", 1, true), { allergy: "yes" }, inPerson)).toEqual(
    questionAt("allergy", 2, true),
  );
});
