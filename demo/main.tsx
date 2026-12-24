import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ClockProvider, GatewayProvider, NavigationProvider } from "@/features/shell";
import { gateways } from "./gateways";
import { useHashNavigation } from "./hash-navigation";
import { RouteView } from "./route-view";

const openedAt = new Date().toISOString();

function Demo() {
  const { navigation, visit } = useHashNavigation();
  return (
    <ClockProvider initial={openedAt}>
      <GatewayProvider gateways={gateways}>
        <NavigationProvider navigation={navigation}>
          <RouteView path={navigation.path} visit={visit} />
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
