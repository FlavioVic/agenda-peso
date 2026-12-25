import "@/features/ui/base.css";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { AppointmentScreen, RescheduleScreen } from "@/features/appointment";
import {
  ClockProvider,
  GatewayProvider,
  type Navigation,
  NavigationProvider,
  paths,
  type Path,
} from "@/features/shell";
import { StageRoot } from "@/features/stage";
import { openSituation, SITUATIONS, type SituationName } from "./appointment-lab/situations";

type Lab = Awaited<ReturnType<typeof openSituation>>;

/** As duas páginas da consulta, dentro do consultório de uma situação só. O resto do produto fica de fora. */
function Pages({ lab }: { lab: Lab }) {
  const { gateways } = lab.practice;
  const [path, setPath] = useState<Path>(paths.appointment);
  const [visit, setVisit] = useState(0);
  const [page, setPage] = useState<ReactNode>(null);
  const refresh = useCallback(() => setVisit((count) => count + 1), []);

  useEffect(() => {
    let isCurrent = true;
    const { patient } = gateways;
    void Promise.all([patient.appointment(), patient.rescheduleOptions()]).then(([appointment, days]) => {
      if (!isCurrent) return;
      if (path === paths.appointment) setPage(<AppointmentScreen key={path} initial={appointment} />);
      else if (path === paths.reschedule && appointment)
        setPage(<RescheduleScreen key={path} initial={{ appointment, days }} />);
      else setPage(<h1>{path}</h1>);
    });
    return () => {
      isCurrent = false;
    };
  }, [gateways, path, visit]);

  const navigation = useMemo<Navigation>(
    () => ({
      path,
      href: (to) => `#${to}`,
      push: setPath,
      replace: setPath,
      back: () => window.history.back(),
      refresh,
      prefetch: () => {},
    }),
    [path, refresh],
  );
  return (
    <ClockProvider initial={new Date(lab.read()).toISOString()} read={lab.read}>
      <GatewayProvider gateways={gateways}>
        <NavigationProvider navigation={navigation}>{page}</NavigationProvider>
      </GatewayProvider>
    </ClockProvider>
  );
}

/** `?situacao=perto#/lab/appointment` abre uma delas. */
export default function AppointmentLab() {
  const name = new URLSearchParams(location.search).get("situacao");
  const isKnown = name !== null && name in SITUATIONS;
  const [lab, setLab] = useState<Lab | null>(null);
  useEffect(() => {
    if (isKnown) void openSituation(name as SituationName).then(setLab);
  }, [isKnown, name]);

  if (isKnown)
    return (
      <StageRoot assets="./" sweeps={false}>
        {lab && <Pages lab={lab} />}
      </StageRoot>
    );
  return (
    <ul style={{ padding: 32, display: "grid", gap: 16 }}>
      {Object.keys(SITUATIONS).map((situation) => (
        <li key={situation}>
          <a href={`?situacao=${situation}#/lab/appointment`}>{situation}</a>
        </li>
      ))}
    </ul>
  );
}
