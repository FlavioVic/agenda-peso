"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  ["/agenda", "Dia"],
  ["/agenda/semana", "Semana"],
  ["/agenda/bloqueios", "Bloqueios"],
  ["/agenda/horarios", "Horários"],
] as const;

export function Tabs() {
  const path = usePathname();
  return TABS.map(([href, label]) => (
    <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
      {label}
    </Link>
  ));
}
