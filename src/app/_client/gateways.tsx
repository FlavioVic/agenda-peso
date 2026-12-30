"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, type ReactNode } from "react";
import type { PatientGateway, StaffGateway } from "@/application/contracts";
import { system } from "@/content/system";
import { GatewayProvider, paths, type Path } from "@/features/shell";
import { signInFor } from "@/features/sign-in/destination";
import { forgetOldNotes, setOwnDevice } from "@/features/staff/shell";
import * as patientActions from "../_server/patient-actions";
import * as staffActions from "../_server/staff-actions";
import { connectGateway, type Refusal } from "./reply";

/** A tela que quiser mostra `message`, que já diz para esperar. As outras caem no "não deu certo" de sempre. */
class TooManyRequests extends Error {
  override readonly name = "TooManyRequests";
  constructor() {
    super(system.tooManyRequests);
  }
}

/** A página está indo embora: a promessa fica aberta, e a tela não pisca um erro no caminho. */
const forever = () => new Promise<never>(() => {});

function useRefuse() {
  const router = useRouter();
  return useMemo(
    () =>
      async (refusal: Refusal): Promise<never> => {
        if (refusal === "too_many_requests") throw new TooManyRequests();
        if (refusal === "invalid_request") throw new Error("Pedido recusado.");
        router.push(
          refusal === "signed_out"
            ? signInFor(`${window.location.pathname}${window.location.search}` as Path)
            : paths.settings,
        );
        return forever();
      },
    [router],
  );
}

export function PatientGatewayProvider({ children }: { children: ReactNode }) {
  const refuse = useRefuse();
  const gateways = useMemo(() => ({ patient: connectGateway<PatientGateway>(patientActions, refuse) }), [refuse]);
  return <GatewayProvider gateways={gateways}>{children}</GatewayProvider>;
}

/** Entrar muda também o que o aparelho pode guardar da anotação, e isso só o navegador sabe fazer. */
function connectStaff(refuse: (refusal: Refusal) => Promise<never>): StaffGateway {
  const gateway = connectGateway<StaffGateway>(staffActions, refuse);
  return {
    ...gateway,
    async signIn(input) {
      const result = await gateway.signIn(input);
      if (result.ok && result.value === "signed_in") setOwnDevice(input.trustDevice);
      return result;
    },
    async recoverPassword(input) {
      const result = await gateway.recoverPassword(input);
      if (result.ok && result.value === "signed_in") setOwnDevice(false);
      return result;
    },
  };
}

export function StaffGatewayProvider({ children }: { children: ReactNode }) {
  const refuse = useRefuse();
  const gateways = useMemo(() => ({ staff: connectStaff(refuse) }), [refuse]);
  // Entrar e o painel passam por aqui.
  useEffect(forgetOldNotes, []);
  return <GatewayProvider gateways={gateways}>{children}</GatewayProvider>;
}
