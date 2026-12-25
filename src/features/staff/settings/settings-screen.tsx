"use client";

import type { ReactNode } from "react";
import type { ScreenInitials } from "@/application/contracts";
import { settings as words } from "@/content/settings";
import { Page } from "@/features/staff/shell";
import { PracticeFields } from "./practice-fields";
import { SaveBar } from "./save-bar";
import { SecondFactor } from "./second-factor";
import { SecurityPart } from "./security-part";
import styles from "./settings.module.css";
import { useSettings } from "./use-settings";
import { VisitRules } from "./visit-rules";
import { WeekHours } from "./week-hours";

interface SettingsScreenProps {
  /** Nulo quando a instalação exige o código e ele está desligado: a única coisa que o servidor deixa fazer é ligar. */
  initial: ScreenInitials["SettingsScreen"] | null;
}

export function SettingsScreen({ initial }: SettingsScreenProps) {
  if (initial) return <WholeSettings initial={initial} />;
  return (
    // Sem sessão completa não há moldura em volta: a margem dela vem daqui.
    <div className={styles.alone}>
      <Page id="settings" title={words.title}>
        <div className={styles.only}>
          <SecondFactor isRequired isOn={false} onSwitch={() => {}} />
        </div>
      </Page>
    </div>
  );
}

function WholeSettings({ initial }: { initial: ScreenInitials["SettingsScreen"] }) {
  const state = useSettings(initial.settings);
  return (
    <Page id="settings" title={words.title}>
      <div className={styles.parts}>
        <Part title={words.hours.heading}>
          <WeekHours state={state} />
        </Part>
        <Part title={words.visits.heading}>
          <VisitRules state={state} />
        </Part>
        <Part title={words.practice.heading}>
          <PracticeFields state={state} />
        </Part>
      </div>
      <SaveBar state={state} />
      <SecurityPart initial={initial.security} />
    </Page>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={styles.part}>
      <h2 className={styles.heading}>{title}</h2>
      {children}
    </section>
  );
}
