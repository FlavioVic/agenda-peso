"use client";

import { useId, useState } from "react";
import type { MeasureSeries } from "@/application/contracts";
import { measures as words } from "@/content/patients";
import { slotAt } from "@/domain/scheduling/time";
import { useNavigation, useNow } from "@/features/shell";
import { Button, Section, Unfold } from "@/features/ui";
import { Pick } from "@/features/ui/pick";
import { Chart } from "./chart";
import { hasChart } from "./chart-scale";
import { MeasureForm } from "./measure-form";
import { MeasureTable } from "./measure-table";
import { measureText } from "@/domain/patient/measure-text";
import styles from "./measures.module.css";

/** Uma medida por vez: o desenho a partir de três pontos, e a tabela sempre. Nada aqui diz se o número é bom. */
export function Measures({ patientId, series }: { patientId: string; series: MeasureSeries[] }) {
  const { day: today } = slotAt(useNow());
  const navigation = useNavigation();
  const name = useId();
  const taken = series.filter(({ points }) => points.length > 0);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [entry, setEntry] = useState({ isOpen: false, number: 0 });
  const [status, setStatus] = useState<string | null>(null);

  const chosen = taken.find(({ id }) => id === chosenId) ?? taken[0];
  const selected = chosen?.points.find(({ id }) => id === selectedId) ?? chosen?.points.at(-1);

  const close = () => setEntry(({ number }) => ({ isOpen: false, number }));
  return (
    <Section
      title={words.heading}
      action={
        <Button
          look="quiet"
          aria-expanded={entry.isOpen}
          aria-controls="measure-form"
          onClick={() => {
            setStatus(null);
            // Cada vez que abre é uma folha limpa, com a data de hoje.
            setEntry(({ isOpen, number }) => ({ isOpen: !isOpen, number: isOpen ? number : number + 1 }));
          }}
        >
          {words.add}
        </Button>
      }
    >
      <Unfold id="measure-form" isOpen={entry.isOpen}>
        <MeasureForm
          key={entry.number}
          patientId={patientId}
          today={today}
          lastMethod={lastMethod(series)}
          isOpen={entry.isOpen}
          onKeep={close}
          onSaved={(measureId) => {
            close();
            setChosenId(measureId);
            setSelectedId(null);
            setStatus(words.done);
            navigation.refresh();
          }}
        />
      </Unfold>
      <p role="status" className={styles.status}>
        {status}
      </p>
      {!chosen || !selected ? (
        <p className={styles.nothing}>{words.empty}</p>
      ) : (
        <>
          <div role="radiogroup" aria-label={words.heading} className={styles.kinds}>
            {taken.map((measure) => (
              <Pick
                key={measure.id}
                type="radio"
                name={name}
                value={measure.id}
                isChosen={measure === chosen}
                wordClassName={styles.kind}
                onChoose={() => {
                  setChosenId(measure.id);
                  setSelectedId(null);
                }}
              >
                {measure.label}
                <span className={styles.latest}>{measureText(measure.points.at(-1)!.value, measure)}</span>
              </Pick>
            ))}
          </div>
          {hasChart(chosen) && (
            <Chart key={chosen.id} series={chosen} selectedId={selected.id} onSelect={setSelectedId} />
          )}
          <MeasureTable
            key={`table ${chosen.id}`}
            series={chosen}
            selectedId={selected.id}
            onSelect={setSelectedId}
            onRemoved={() => {
              setStatus(words.removed);
              navigation.refresh();
            }}
          />
        </>
      )}
    </Section>
  );
}

function lastMethod(series: MeasureSeries[]) {
  const last = series.flatMap(({ points }) => points).toSorted((a, b) => a.day.localeCompare(b.day));
  return last.findLast(({ method }) => method)?.method ?? "";
}
