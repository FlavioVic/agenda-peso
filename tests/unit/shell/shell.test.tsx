import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import {
  ClockProvider,
  GatewayProvider,
  Link,
  NavigationProvider,
  paths,
  useGateway,
  useNow,
  type Navigation,
} from "@/features/shell";
import { createPractice } from "../../../demo/practice";

const navigation: Navigation = {
  path: "/",
  href: (to) => `#${to}`,
  push: () => {},
  replace: () => {},
  back: () => {},
  refresh: () => {},
  prefetch: () => {},
};

const { patient } = createPractice({ storage: null, address: String, version: "1" }).gateways;

describe("useGateway", () => {
  const Probe = () => String(typeof useGateway("patient").book);

  test("entrega o gateway do lado pedido", () => {
    const gateways = { patient };
    const page = renderToStaticMarkup(
      <GatewayProvider gateways={gateways}>
        <Probe />
      </GatewayProvider>,
    );
    expect(page).toBe("function");
  });

  test("tela de paciente não alcança o gateway do painel", () => {
    const StaffProbe = () => String(useGateway("staff"));
    const page = (
      <GatewayProvider gateways={{ patient }}>
        <StaffProbe />
      </GatewayProvider>
    );
    expect(() => renderToStaticMarkup(page)).toThrow('"staff"');
  });
});

describe("Link", () => {
  const render = (children: ReactNode) =>
    renderToStaticMarkup(<NavigationProvider navigation={navigation}>{children}</NavigationProvider>);

  test("escreve o endereço do jeito de quem hospeda", () => {
    expect(render(<Link to={paths.visit("a1")}>Abrir</Link>)).toBe('<a href="#/painel/consultas/a1">Abrir</a>');
  });

  test("sem navegação por cima, diz o que falta", () => {
    expect(() => renderToStaticMarkup(<Link to="/">Abrir</Link>)).toThrow("NavigationProvider");
  });
});

test("useNow repete a hora do servidor na primeira pintura, no começo do minuto", () => {
  const Now = () => useNow();
  const page = renderToStaticMarkup(
    <ClockProvider initial="2027-03-15T13:29:59.900Z" read={() => 0}>
      <Now />
    </ClockProvider>,
  );
  expect(page).toBe("2027-03-15T13:29:00.000Z");
});
