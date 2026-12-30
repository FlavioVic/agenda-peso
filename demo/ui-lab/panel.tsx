import { useState } from "react";
import { patients } from "@/content/patients";
import { settings } from "@/content/settings";
import { Button, Facts, Row, Rows, SearchField, Section, Switch, Title } from "@/features/ui";

/** Sem cena: o painel é só letra, fio e a cor da pedra na sombra. */
export function PanelSheet() {
  const [query, setQuery] = useState("");
  const [closes, setCloses] = useState(true);
  return (
    <main style={{ maxWidth: 1040, margin: "0 auto", padding: "48px 24px" }}>
      <Title screenId="panel" hint="Caio Nunes, 9h">
        Hoje
      </Title>
      <div
        style={{
          marginTop: 32,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 26rem), 1fr))",
          gap: "48px 72px",
        }}
      >
        <div>
          <Section title="Terça, 12 de janeiro" action={<Button look="quiet">Encaixar</Button>}>
            <Rows label="Consultas de hoje">
              <Row lead="7h30" title="Lia Torres" detail="Retorno, presencial" aside="Veio" to="/painel" isFaded />
              <Row
                lead="9h"
                title="Caio Nunes"
                detail="Primeira consulta, on-line"
                aside="Anamnese pronta"
                to="/painel"
                isCurrent
              />
              <Row
                lead="10h30"
                title="Ana Souza"
                detail="Primeira consulta, presencial"
                aside="Sem anamnese"
                to="/painel"
              />
              <Row lead="12h" title="Livre" onPress={() => {}} />
              <Row lead="14h" title="Bloqueado" detail="Congresso" isFaded />
            </Rows>
          </Section>
        </div>
        <div>
          <Section title="Antes de chamar">
            <Facts
              facts={[
                { label: "Atenção", value: "Falta de ar com amendoim", isAlert: true },
                { label: "Objetivo", value: "Comer melhor, ter mais disposição" },
                { label: "Recado", value: "Trabalho em plantão e como em horário diferente toda semana." },
                { label: "Remédios", value: "Losartana 50 mg, uma de manhã" },
              ]}
            />
          </Section>
          <Section title="Pacientes">
            <SearchField label={patients.search} value={query} onChange={setQuery} clear={patients.clearSearch} />
            <Switch label={settings.visits.holidays} isOn={closes} onChange={setCloses} />
            <Switch
              label="Pedir um código ao entrar"
              hint="Além da senha."
              isOn={!closes}
              onChange={(on) => setCloses(!on)}
            />
          </Section>
        </div>
      </div>
    </main>
  );
}
