import Link from "next/link";
import { isDemo, APP_NAME } from "@/config";
import { LogoMark } from "./logo";
import styles from "./site-header.module.css";

export function SiteHeader() {
  return (
    <>
      {isDemo() && <p className={styles.demo}>Demonstração com pacientes fictícios. Não informe dados reais.</p>}
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>
          <LogoMark />
          {APP_NAME}
        </Link>
        <nav aria-label="Principal">
          <Link href="/">Marcar</Link>
          <Link href="/consulta">Minha consulta</Link>
          <Link href="/agenda" prefetch={false}>
            Agenda
          </Link>
        </nav>
      </header>
    </>
  );
}
