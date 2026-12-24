const GROUPS = ["block", "patient", "visit", "attempt", "measurement", "notice", "session", "audit"] as const;

/** UUID que não muda de um dia para o outro: endereço aberto na demonstração continua valendo depois de recomeçar. */
export const fixtureId = (group: (typeof GROUPS)[number], number: number) =>
  `a9e4da00-0000-4000-8${String(GROUPS.indexOf(group)).padStart(3, "0")}-${String(number).padStart(12, "0")}`;
