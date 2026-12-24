import { paths } from "@/features/shell";

export type Place = "today" | "week" | "patients" | "notices" | "settings";

const [HOME, ...OTHERS]: { place: Place; path: string }[] = [
  { place: "today", path: paths.today },
  { place: "week", path: paths.week },
  { place: "patients", path: paths.patients },
  { place: "notices", path: paths.notices },
  { place: "settings", path: paths.settings },
];

/** Nulo na consulta aberta: chega-se nela por qualquer um dos lugares, e acender um deles seria palpite. */
export function placeOf(address: string): Place | null {
  const [path = ""] = address.split(/[?#]/);
  if (path === HOME?.path) return HOME.place;
  return OTHERS.find((other) => path === other.path || path.startsWith(`${other.path}/`))?.place ?? null;
}
