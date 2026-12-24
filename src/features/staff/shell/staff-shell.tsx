"use client";

import type { ReactNode } from "react";
import { notices as noticeWords } from "@/content/notices";
import { staffShell as words } from "@/content/today";
import { Signature } from "@/design";
import { paths, useGateway, useNavigation, type Path } from "@/features/shell";
import { forgetNotes } from "./own-device";
import { PlaceButton, PlaceLink } from "./place";
import { placeOf, type Place } from "./places";
import styles from "./staff-shell.module.css";

interface StaffShellProps {
  /** Avisos atrasados e de hoje. */
  dueNotices: number;
  children: ReactNode;
}

const PLACES: { place: Place; to: Path; name: string }[] = [
  { place: "today", to: paths.today, name: words.today },
  { place: "week", to: paths.week, name: words.week },
  { place: "patients", to: paths.patients, name: words.patients },
  { place: "notices", to: paths.notices, name: words.notices },
];

/** A moldura do painel: quatro lugares, embaixo no celular e no alto no computador. Ajustes fica à parte. */
export function StaffShell({ dueNotices, children }: StaffShellProps) {
  const navigation = useNavigation();
  const gateway = useGateway("staff");
  const current = placeOf(navigation.path);

  const leave = async () => {
    forgetNotes();
    await gateway.signOut();
    navigation.replace(paths.signIn);
  };

  return (
    <div className={styles.frame}>
      <header className={styles.head}>
        <span className={styles.name}>
          <Signature capHeight={16} />
        </span>
        <nav aria-label={words.navigation} className={styles.places}>
          <ul>
            {PLACES.map(({ place, to, name }) => (
              <li key={place}>
                <PlaceLink to={to} isCurrent={place === current}>
                  {name}
                  {place === "notices" && dueNotices > 0 && (
                    <>
                      <span className={styles.count} aria-hidden="true">
                        {dueNotices}
                      </span>
                      <span className={styles.unseen}>, {noticeWords.due(dueNotices)}</span>
                    </>
                  )}
                </PlaceLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.aside}>
          <PlaceLink to={paths.settings} isCurrent={current === "settings"}>
            {words.settings}
          </PlaceLink>
          <PlaceButton onClick={() => void leave()}>{words.signOut}</PlaceButton>
        </div>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
