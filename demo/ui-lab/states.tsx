import { useState } from "react";
import { booking } from "@/content/booking";
import { intake } from "@/content/intake";
import { Button, ChooseMany, ChooseOne, Days, Hours, Row, Rows } from "@/features/ui";
import { DAYS, dayName, FEW_HOURS, MANY_HOURS } from "./booking";
import { Case, Group, HUGE, nothing } from "./case";
import { Actions } from "./states-actions";
import { Fields } from "./states-fields";

const FOODS = [
  { id: "a", label: "Leite" },
  { id: "b", label: "Relação difícil com a comida, como compulsão" },
  { id: "c", label: "Não chega hoje", isOff: true },
];

/** Tudo em todos os estados, para olhar de uma vez e para a automação medir. */
export function StatesSheet() {
  return (
    <main style={{ maxWidth: 1180, margin: "0 auto", padding: "40px 24px 80px" }}>
      <h1 style={{ position: "absolute", opacity: 0 }}>Estados</h1>
      <Choices />
      <Times />
      <Fields />
      <Actions />
      <Lists />
    </main>
  );
}

function Choices() {
  const [one, setOne] = useState<string | null>("a");
  const [many, setMany] = useState<string[]>(["a", "b"]);
  const toggle = (id: string) =>
    setMany((all) => (all.includes(id) ? all.filter((item) => item !== id) : [...all, id]));
  return (
    <Group title="Escolher">
      <Case name="uma, com opção desligada">
        <ChooseOne legend="Uma" options={FOODS} value={one} onChange={setOne} />
      </Case>
      <Case name="várias">
        <ChooseMany legend="Várias" options={FOODS} values={many} onToggle={toggle} />
      </Case>
      <Case name="erro">
        <ChooseMany
          legend="Com erro"
          options={FOODS}
          values={[]}
          onToggle={nothing}
          problem={intake.problems.goals.missing}
        />
      </Case>
      <Case name="grupo desligado">
        <ChooseOne legend="Desligada" isOff options={FOODS} value="a" onChange={nothing} />
      </Case>
      <Case name="lado a lado">
        <ChooseOne
          layout="row"
          showLegend
          legend="Toma algum remédio?"
          options={FOODS.slice(0, 1)}
          value={null}
          onChange={nothing}
        />
      </Case>
      <Case name="texto enorme">
        <ChooseOne
          legend="Enorme"
          options={[
            { id: "a", label: HUGE },
            { id: "b", label: HUGE },
          ]}
          value="a"
          onChange={nothing}
        />
      </Case>
    </Group>
  );
}

function Times() {
  const [day, setDay] = useState("2027-01-12");
  const [start, setStart] = useState(540);
  const { time, errors } = booking;
  const strip = { legend: "Dia", nameOf: dayName, earlier: time.earlierDays, later: time.laterDays };
  return (
    <Group title="Dia e hora">
      <Case name="dias">
        <Days {...strip} days={DAYS} value={day} onChange={setDay} />
      </Case>
      <Case name="dias chegando">
        <Days {...strip} isLoading days={[]} value={null} onChange={nothing} />
      </Case>
      <Case name="muitas horas">
        <Hours legend="Hora" groups={MANY_HOURS} value={start} onChange={setStart} />
      </Case>
      <Case name="horas chegando">
        <Hours legend="Hora" isLoading groups={[]} value={null} onChange={nothing} />
      </Case>
      <Case name="uma hora já foi">
        <Hours
          legend="Hora"
          groups={FEW_HOURS}
          taken={[930]}
          value={null}
          onChange={nothing}
          problem={errors.slot_taken}
        />
      </Case>
    </Group>
  );
}

function Lists() {
  return (
    <Group title="Listar">
      <Case name="chegando">
        <Rows isLoading={3} />
      </Case>
      <Case name="pior caso">
        <Rows label="Pior caso">
          <Row
            lead="10h30"
            title="Maria Aparecida do Nascimento Albuquerque Vasconcelos"
            detail="Primeira consulta, presencial"
            aside="Anamnese começada"
            onPress={nothing}
          />
          <Row title="Zé" aside="Anamnese pronta" actions={<Button look="quiet">Avisar</Button>} />
        </Rows>
      </Case>
    </Group>
  );
}
