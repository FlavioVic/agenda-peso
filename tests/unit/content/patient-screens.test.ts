import { expect, test } from "vitest";
import { appointment } from "@/content/appointment";
import { booking } from "@/content/booking";
import { capitalize, longDay, longSlot, shortSlot, spokenSlot } from "@/content/format";
import { allergyReactionStep, intake, intakeFields, intakeScreens, medicationHint } from "@/content/intake";
import { FIELDS, optionsOf } from "@/domain/intake/fields";
import { SCREENS } from "@/domain/intake/questions";
import { intakeOptions } from "@/content/intake-options";
import { PROFESSIONAL, SLOT } from "./phrases";

/**
 * O que se lê na tela, no estado com mais texto. Ficam fora o que se toca (respostas, dias, horas e botões), o
 * exemplo apagado dentro do campo e o dado: nome, dia, hora, duração e contagem.
 */
const fields = (...ids: (keyof typeof intakeFields)[]) =>
  ids.flatMap((id) => [intakeFields[id].label, intakeFields[id].hint ?? ""]);
const asked = (id: keyof typeof intakeScreens) => [intakeScreens[id].title, intakeScreens[id].hint ?? ""];

const readings: Record<string, string[]> = {
  "marcar, hora": [booking.time.title(PROFESSIONAL), booking.time.lasts(50)],
  "marcar, quem vem": [booking.person.title(SLOT), booking.person.name, booking.person.phone],
  marcada: [booking.booked.title, booking.booked.when(SLOT), booking.booked.keepLink, booking.booked.answerHint(11)],
  "minha consulta, on-line e sem respostas": [
    appointment.title,
    appointment.when(SLOT),
    appointment.startsIn({ days: 5, minutes: 7200 }),
    appointment.withWhom(PROFESSIONAL),
    appointment.type("first", "online"),
    appointment.call.soon(15),
    appointment.answers.startHint(12),
    appointment.changeUntil(SLOT),
  ],
  "minha consulta, em cima da hora": [appointment.title, appointment.when(SLOT), appointment.tooLate],
  "minha consulta, já passou": [appointment.past.title],
  "cancelada pelo consultório": [appointment.cancelledByPractice.title, appointment.cancelledByPractice.was(SLOT)],
  "sem link": [appointment.noLink.title, appointment.noLink.hint],
  "os 4 números": [appointment.unlock.title, appointment.unlock.digits],
  "mudar o horário": [appointment.reschedule.title, appointment.reschedule.from(SLOT)],
  "o que você quer alcançar": [...asked("goals"), ...fields("otherGoal")],
  nascimento: [...asked("birth"), ...Object.values(intake.date), ...fields("sexAtBirth", "pregnancy")],
  "o que atrapalha": asked("obstacles"),
  medidas: [...asked("measures"), ...fields("weight", "height")],
  "problema de saúde": [...asked("conditions"), ...fields("conditionDetails")],
  remédio: [...asked("medication"), ...fields("medications"), medicationHint.in_person],
  "comida que faz mal": [...asked("allergy"), ...fields("allergyFoods", "otherAllergyFood")],
  "o que você sente": [allergyReactionStep.title, allergyReactionStep.hint ?? ""],
  "comida que não come": [...asked("pattern"), ...fields("dislikes")],
  atividade: [...asked("activity"), ...fields("activities")],
  "um dia comum": [...asked("day"), ...fields("morning", "lunch", "afternoon", "evening")],
  "um dia comum, escrevendo": [
    intakeScreens.day.title,
    intake.dictation,
    ...fields("morning", "lunch", "afternoon", "evening"),
  ],
  sono: asked("sleep"),
  recado: [...asked("message"), ...fields("message")],
  fim: [intake.done.title(PROFESSIONAL), intake.done.when(SLOT)],
  "suas respostas": [intake.review.title, intake.review.editable],
};

const DATA = [
  spokenSlot(SLOT),
  longSlot(SLOT),
  longDay(SLOT.day),
  shortSlot(SLOT),
  PROFESSIONAL,
  "Primeira consulta, on-line",
];
const withoutData = (text: string) =>
  DATA.flatMap((data) => [data, capitalize(data)])
    .reduce((rest, data) => rest.replaceAll(data, " "), text)
    .replaceAll(/\d+ (?:min|dias|perguntas)/g, " ");
const countWords = (texts: string[]) => withoutData(texts.join(" ")).match(/[\p{L}\d-]+/gu)?.length ?? 0;

test.each(Object.entries(readings))("%s: menos de 25 palavras para ler", (_, texts) => {
  expect(countWords(texts)).toBeLessThan(25);
});

test("menina de 10 a 17 anos é a exceção: entram o responsável, com a frase da ata, e a gestação", () => {
  const minor = [
    ...asked("birth"),
    ...Object.values(intake.date),
    ...fields("guardianName", "sexAtBirth", "pregnancy"),
  ];
  expect(countWords(minor)).toBe(33);
});

test("cada tela tem pergunta, e as opções saem na ordem do domínio", () => {
  expect(Object.keys(intakeScreens)).toEqual(SCREENS.map(({ id }) => id).filter((id) => id !== "consent"));
  for (const [id, options] of Object.entries(intakeOptions)) {
    expect(Object.keys(options)).toEqual(optionsOf(id as keyof typeof intakeOptions));
  }
});

test("todo campo de texto que se escreve com as próprias palavras tem exemplo", () => {
  // Nome não leva exemplo: pareceria já preenchido.
  const free = Object.entries(FIELDS).filter(([id, { kind }]) => /text$/.test(kind) && id !== "guardianName");
  expect(free.length).toBeGreaterThan(8);
  expect(free.filter(([id]) => !intakeFields[id as keyof typeof intakeFields].example)).toEqual([]);
});
