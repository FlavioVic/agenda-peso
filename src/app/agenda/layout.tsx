import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireProfessional } from "@/server/session";
import { signOut } from "../entrar/actions";
import styles from "./agenda.module.css";
import { Tabs } from "./tabs";

export const metadata: Metadata = { title: "Agenda" };

export default async function AgendaLayout({ children }: { children: ReactNode }) {
  await requireProfessional();
  return (
    <div className={styles.page}>
      <nav className={styles.tabs} aria-label="Agenda">
        <Tabs />
        <form action={signOut}>
          <button className="quiet">Sair</button>
        </form>
      </nav>
      {children}
    </div>
  );
}
