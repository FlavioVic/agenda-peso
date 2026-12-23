import type { Metadata } from "next";
import { DAY_MINUTES, formatLongDay, formatTime, fromInstant, parseTime } from "@/domain/scheduling/time";
import { db } from "@/server/db/client";
import { type BlockView, listBlocks } from "@/server/db/queries";
import { requireProfessional } from "@/server/session";
import { deleteBlock } from "../actions";
import styles from "../agenda.module.css";
import { dayFromQuery } from "../load";
import { BlockForm } from "./block-form";

export const metadata: Metadata = { title: "Bloqueios" };

const timeOf = ({ start, end }: BlockView) =>
  start === 0 && end === DAY_MINUTES ? "Dia inteiro" : `${formatTime(start)} às ${end === DAY_MINUTES ? "24:00" : formatTime(end)}`;

export default async function BlocksPage({ searchParams }: PageProps<"/agenda/bloqueios">) {
  await requireProfessional();
  const { dia, hora } = await searchParams;
  const day = dayFromQuery(dia);
  const start = parseTime(String(hora ?? ""));
  const blocks = await listBlocks(db(), fromInstant(new Date()).day);
  return (
    <div className={styles.split}>
      <section className="stack">
        <h2>Bloqueios</h2>
        <p>
          Nesses períodos os pacientes não veem horários livres. Os feriados nacionais já entraram; inclua Carnaval, Corpus Christi e
          feriados locais se for o caso.
        </p>
        {blocks.length === 0 && <p className="muted">Nenhum bloqueio pela frente.</p>}
        <ul className={styles.list}>
          {blocks.map((block) => (
            <li key={block.id} className="row between">
              <div>
                <b>
                  {formatLongDay(block.fromDay)}
                  {block.toDay > block.fromDay && ` a ${formatLongDay(block.toDay).toLowerCase()}`}
                </b>
                <br />
                <span className="muted">
                  {timeOf(block)}. {block.reason}
                </span>
              </div>
              <form action={deleteBlock.bind(null, block.id)}>
                <button aria-label={`Remover bloqueio de ${formatLongDay(block.fromDay)}`}>Remover</button>
              </form>
            </li>
          ))}
        </ul>
      </section>
      <BlockForm key={`${day}-${start}`} day={day} start={start} />
    </div>
  );
}
