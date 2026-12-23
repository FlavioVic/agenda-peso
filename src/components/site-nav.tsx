"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Um caminho só por página. A agenda tem as próprias abas. */
export function SiteNav() {
  const path = usePathname();
  if (path.startsWith("/agenda")) return null;
  return (
    <nav aria-label="Principal">
      {path === "/consulta" ? <Link href="/">Marcar consulta</Link> : <Link href="/consulta">Minha consulta</Link>}
    </nav>
  );
}
