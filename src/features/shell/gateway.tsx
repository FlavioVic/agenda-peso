"use client";

import { createContext, use, type ReactNode } from "react";
import type { PatientGateway, StaffGateway } from "@/application/contracts";

export interface Gateways {
  patient: PatientGateway;
  staff: StaffGateway;
}

const GatewayContext = createContext<Partial<Gateways>>({});

interface GatewayProviderProps {
  /** Só o do lado que está na tela: página de paciente não recebe o do painel. */
  gateways: Partial<Gateways>;
  children: ReactNode;
}

export function GatewayProvider({ gateways, children }: GatewayProviderProps) {
  return <GatewayContext value={gateways}>{children}</GatewayContext>;
}

/** `useGateway("patient")` ou `useGateway("staff")`. */
export function useGateway<A extends keyof Gateways>(audience: A): Gateways[A] {
  const gateway = use(GatewayContext)[audience];
  if (!gateway)
    throw new Error(`Esta tela usa o gateway "${audience}", mas nenhum GatewayProvider acima dela o fornece.`);
  return gateway;
}
