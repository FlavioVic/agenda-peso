"use client";

import { useId, useState } from "react";
import type { MeasureSeries } from "@/application/contracts";
import { consent } from "@/content/consent";
import { fullDate } from "@/content/format";
import { measures as words } from "@/content/patients";
import { system } from "@/content/system";
import { useGateway } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { Button, Confirm } from "@/features/ui";
import { classes } from "@/features/ui/classes";
import type { MeasurePoint } from "./chart-scale";
import { measureText } from "@/domain/patient/measure-text";
import styles from "./table.module.css";

/** Quantas linhas cabem sem empurrar o resto da ficha. As outras abrem no lugar. */
const SHOWN = 8;

interface MeasureTableProps {
  series: MeasureSeries;
  selectedId: string;
  onSelect: (id: string) => void;
  onRemoved: () => void;
}

/**
 * Os mesmos números do desenho, do mais novo para o mais velho. O método aparece uma vez por trecho, onde ele começa.
 * Tocar numa linha a escolhe, como tocar no ponto dela, e só a escolhida oferece "Apagar".
 */
export function MeasureTable({ series, selectedId, onSelect, onRemoved }: MeasureTableProps) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem, setProblem } = useAction();
  const [isWhole, setWhole] = useState(false);
  const [failedId, setFailedId] = useState<string | null>(null);
  const id = useId();
  const newest = series.points.toReversed();
  const shown = isWhole ? newest : newest.slice(0, SHOWN);

  const remove = (point: MeasurePoint) =>
    run(async () => {
      setFailedId(point.id);
      const result = await gateway.removeMeasurement(point.id);
      if (result.ok) return onRemoved();
      setProblem(words.errors.remove[result.error]);
    });

  return (
    <div className={styles.block}>
      {/* A grade tira os papéis que a tabela teria sozinha, e por isso eles vêm escritos. */}
      <table id={id} role="table" className={styles.table} aria-label={series.label}>
        {stretches(shown).map(({ method, points }) => (
          <tbody key={points[0]!.id} role="rowgroup">
            {method && (
              <tr role="row">
                <th role="rowheader" scope="rowgroup" colSpan={3} className={styles.method}>
                  {method}
                </th>
              </tr>
            )}
            {points.map((point) => (
              <tr key={point.id} role="row" className={classes(point.id === selectedId && styles.on)}>
                <th role="rowheader" scope="row">
                  <button
                    type="button"
                    className={styles.choose}
                    aria-pressed={point.id === selectedId}
                    onClick={() => onSelect(point.id)}
                  >
                    {fullDate(point.day)}
                  </button>
                </th>
                <td role="cell" className={styles.value}>
                  {measureText(point.value, series)}
                </td>
                <td role="cell" className={styles.remove}>
                  {point.id === selectedId && (
                    <Confirm
                      look="text"
                      open={words.removeOpen}
                      question={words.removeQuestion(measureText(point.value, series), point.day)}
                      confirm={words.removeConfirm}
                      keep={words.keep}
                      waiting={isWorking && failedId === point.id ? system.working : null}
                      problem={failedId === point.id ? problem : null}
                      onConfirm={() => void remove(point)}
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      {newest.length > SHOWN && (
        <Button
          look="quiet"
          reserve={[consent.readAll, consent.readLess]}
          aria-expanded={isWhole}
          aria-controls={id}
          onClick={() => setWhole((before) => !before)}
        >
          {isWhole ? consent.readLess : consent.readAll}
        </Button>
      )}
    </div>
  );
}

function stretches(points: readonly MeasurePoint[]) {
  const all: { method: string | null; points: MeasurePoint[] }[] = [];
  for (const point of points) {
    const last = all.at(-1);
    if (last && last.method === point.method) last.points.push(point);
    else all.push({ method: point.method, points: [point] });
  }
  return all;
}
