import { useState } from "react";
import { booking } from "@/content/booking";
import { intake, intakeFields, intakeOptions, intakeScreens } from "@/content/intake";
import { system } from "@/content/system";
import { BackIcon } from "@/design";
import { toggleOption } from "@/domain/intake/screens";
import { Stage } from "@/features/stage";
import {
  Button,
  ButtonLink,
  ChooseMany,
  ChooseOne,
  DateField,
  DigitsField,
  LongField,
  NO_DATE,
  PhoneField,
  Screen,
  Stack,
  TextField,
} from "@/features/ui";

const has = (key: string) => new URLSearchParams(location.search).has(key);
const optionsOf = <Id extends string>(words: Record<Id, string>) =>
  (Object.entries(words) as [Id, string][]).map(([id, label]) => ({ id, label }));

const back = (
  <Button look="text" icon={<BackIcon size="1.25rem" />}>
    {intake.back}
  </Button>
);
const leave = <Button look="text">{intake.leave.open}</Button>;

export function PersonSheet() {
  const [name, setName] = useState(has("vazio") ? "" : "Ana Souza");
  const [phone, setPhone] = useState(has("vazio") ? "" : "11912345678");
  const [isSending, setSending] = useState(has("espera"));
  const slot = { day: "2027-01-12", start: 1050 };
  const { person, errors } = booking;
  return (
    <Stage state={{ scene: "booking", minutes: 1050 }}>
      <Screen
        id="person"
        hasField
        title={person.title(slot)}
        onSubmit={() => setSending(true)}
        action={
          <Button type="submit" wide waiting={isSending ? person.submitting : null}>
            {person.submit(slot)}
          </Button>
        }
      >
        <TextField
          label={person.name}
          example={person.nameExample}
          autoComplete="name"
          enterKeyHint="next"
          value={name}
          onChange={setName}
        />
        <PhoneField
          label={person.phone}
          example={person.phoneExample}
          enterKeyHint="go"
          value={phone}
          onChange={setPhone}
          problem={has("erro") ? errors.invalid_phone : null}
        />
        <ButtonLink look="text" to="/">
          {person.privacy}
        </ButtonLink>
      </Screen>
    </Stage>
  );
}

export function GoalsSheet() {
  const [goals, setGoals] = useState<(keyof typeof intakeOptions.goals)[]>(["eat_better", "energy"]);
  return (
    <Stage state={{ scene: "booking", minutes: 540 }}>
      <Screen
        id="goals"
        title={intakeScreens.goals.title}
        hint={intakeScreens.goals.hint}
        progress={intake.progress(1, 11)}
        status={intake.saving.done}
        back={back}
        leave={leave}
        action={<Button>{intake.next}</Button>}
      >
        <ChooseMany
          legend={intakeFields.goals.label}
          options={optionsOf(intakeOptions.goals)}
          values={goals}
          onToggle={(goal) => setGoals((before) => toggleOption("goals", before, goal) as typeof before)}
        />
      </Screen>
    </Stage>
  );
}

export function BirthSheet() {
  const [birth, setBirth] = useState(has("vazio") ? NO_DATE : { day: "12", month: "03", year: "1980" });
  const [sex, setSex] = useState<keyof typeof intakeOptions.sexAtBirth | null>("female");
  return (
    <Stage state={{ scene: "booking", minutes: 540 }}>
      <Screen
        id="birth"
        hasField
        title={intakeScreens.birth.title}
        hint={intakeScreens.birth.hint}
        progress={intake.progress(2, 11)}
        back={back}
        leave={leave}
        action={<Button>{intake.next}</Button>}
      >
        <Stack>
          <DateField
            label={intakeFields.birthDate.label}
            hideLabel
            names={intake.date}
            isBirthday
            value={birth}
            onChange={setBirth}
            problem={has("erro") ? intake.problems.birthDate.invalid : null}
          />
          <ChooseOne
            legend={intakeFields.sexAtBirth.label}
            showLegend
            options={optionsOf(intakeOptions.sexAtBirth)}
            value={sex}
            onChange={setSex}
          />
        </Stack>
      </Screen>
    </Stage>
  );
}

export function MessageSheet() {
  const [text, setText] = useState(has("vazio") ? "" : "Trabalho em plantão e como em horário diferente toda semana.");
  return (
    <Stage state={{ scene: "booking", minutes: 1140 }}>
      <Screen
        id="message"
        hasField
        title={intakeScreens.message.title}
        hint={intakeScreens.message.hint}
        progress={intake.progress(11, 11)}
        back={back}
        leave={leave}
        action={<Button>{intake.send("Marina")}</Button>}
      >
        <Stack gap="tight">
          <LongField
            label={intakeFields.message.label}
            hideLabel
            lines={3}
            limit={has("fim") ? 90 : 1000}
            lettersLeft={system.lettersLeft}
            example={intakeFields.message.example}
            value={text}
            onChange={setText}
          />
        </Stack>
      </Screen>
    </Stage>
  );
}

export function DigitsSheet() {
  const [digits, setDigits] = useState("56");
  return (
    <Stage state={{ scene: "booking", minutes: 720 }}>
      <Screen
        id="digits"
        hasField
        title="Os 4 últimos números do WhatsApp usado para marcar"
        action={<Button disabled={digits.length < 4}>Abrir</Button>}
      >
        <DigitsField
          label="4 últimos números"
          hideLabel
          length={4}
          value={digits}
          onChange={setDigits}
          problem={has("erro") ? "Não são esses. Tente os do WhatsApp de quem marcou para você." : null}
        />
      </Screen>
    </Stage>
  );
}
