import Link from "next/link";
import { addDays, type Day } from "@/domain/scheduling/time";

interface Props {
  title: string;
  path: string;
  day: Day;
  step: number;
}

export function DateNav({ title, path, day, step }: Props) {
  return (
    <div className="row between">
      <h2>{title}</h2>
      <div className="row">
        <Link className="button" href={`${path}?dia=${addDays(day, -step)}`} aria-label="Anterior">
          ‹
        </Link>
        <Link className="button" href={path}>
          Hoje
        </Link>
        <Link className="button" href={`${path}?dia=${addDays(day, step)}`} aria-label="Próximo">
          ›
        </Link>
      </div>
    </div>
  );
}
