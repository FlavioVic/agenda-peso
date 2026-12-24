import { useState } from "react";
import { booking } from "@/content/booking";
import { intake } from "@/content/intake";
import { system } from "@/content/system";
import {
  Button,
  DateField,
  DigitsField,
  HourField,
  LongField,
  NumberField,
  PhoneField,
  SearchField,
  TextField,
} from "@/features/ui";
import { Case, Group, HUGE, nothing } from "./case";

/** Os campos em todos os estados. */
export function Fields() {
  const [text, setText] = useState("Ana Souza");
  const [phone, setPhone] = useState("11912345678");
  const [weight, setWeight] = useState("68,5");
  const [birth, setBirth] = useState({ day: "31", month: "02", year: "1980" });
  const [digits, setDigits] = useState("56");
  const [hour, setHour] = useState<number | null>(510);
  const [long, setLong] = useState("Como em horário diferente toda semana.");
  const { problems, date } = intake;
  return (
    <Group title="Escrever">
      <Case name="vazio">
        <TextField label="Nome" example="Ana Souza" hint="Como está no documento." value="" onChange={nothing} />
      </Case>
      <Case name="preenchido, com um toque na linha">
        <TextField
          label="Café da manhã"
          value={text}
          onChange={setText}
          aside={<Button look="text">{intake.nothing}</Button>}
        />
      </Case>
      <Case name="desligado">
        <TextField label="Nome" isOff value={text} onChange={nothing} />
      </Case>
      <Case name="chegando">
        <TextField label="Nome" isLoading value="" onChange={nothing} />
      </Case>
      <Case name="erro">
        <PhoneField label="WhatsApp" value={phone} onChange={setPhone} problem={booking.errors.invalid_phone} />
      </Case>
      <Case name="número com unidade">
        <NumberField label="Peso" unit={intake.units.weight} value={weight} onChange={setWeight} />
      </Case>
      <Case name="data, com erro">
        <DateField
          label="Nascimento"
          names={date}
          value={birth}
          onChange={setBirth}
          problem={problems.birthDate.invalid}
        />
      </Case>
      <Case name="quatro números">
        <DigitsField label="4 últimos números" length={4} value={digits} onChange={setDigits} />
      </Case>
      <Case name="hora">
        <HourField label="Das" value={hour} onChange={setHour} hint="Vale 8, 830 ou 8h30." />
      </Case>
      <Case name="busca">
        <SearchField label="Nome ou WhatsApp" clear="Limpar" value={text} onChange={setText} />
      </Case>
      <Case name="texto longo, perto do fim">
        <LongField
          label="Recado"
          lines={2}
          limit={80}
          lettersLeft={system.lettersLeft}
          value={long}
          onChange={setLong}
        />
      </Case>
      <Case name="texto longo que passou, com erro">
        <LongField
          label="Recado"
          limit={80}
          lettersLeft={system.lettersLeft}
          value={`${HUGE}. ${HUGE}.`}
          onChange={nothing}
          problem="Falta cortar."
        />
      </Case>
    </Group>
  );
}
