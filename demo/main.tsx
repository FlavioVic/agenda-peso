import "@/features/ui/base.css";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ClockProvider, GatewayProvider, NavigationProvider } from "@/features/shell";
import { StageRoot } from "@/features/stage";
import { type FileProblem, FileProblemNotice } from "./file-problem";
import { followLinks } from "./files";
import { gateways, storage } from "./gateways";
import { currentPath, useHashNavigation } from "./hash-navigation";
import { watchOtherTabs } from "./other-tabs";
import { RouteView } from "./route-view";
import { findFile } from "./routes";

const openedAt = new Date().toISOString();

function Demo() {
  const { navigation, visit } = useHashNavigation();
  const { path, refresh } = navigation;
  const [problem, setProblem] = useState<{ name: FileProblem; path: string } | null>(null);
  useEffect(() => watchOtherTabs(refresh), [refresh]);
  useEffect(
    () =>
      followLinks({
        findFile,
        opensTabs: storage !== null,
        onProblem: (name) => setProblem({ name, path: currentPath() }),
      }),
    [],
  );

  const view = <RouteView path={path} visit={visit} />;
  // O laboratório monta a própria mesa.
  const isLab = import.meta.env.DEV && path.startsWith("/lab");
  return (
    <ClockProvider initial={openedAt}>
      <GatewayProvider gateways={gateways}>
        <NavigationProvider navigation={navigation}>
          {isLab ? view : <StageRoot assets="./">{view}</StageRoot>}
          {/* O recado é desta tela: mudou de tela, ele não vale mais. */}
          <FileProblemNotice problem={problem?.path === path ? problem.name : null} onClose={() => setProblem(null)} />
        </NavigationProvider>
      </GatewayProvider>
    </ClockProvider>
  );
}

createRoot(document.querySelector("#root")!).render(
  <StrictMode>
    <Demo />
  </StrictMode>,
);
