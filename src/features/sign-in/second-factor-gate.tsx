"use client";

import { useState, type ReactNode } from "react";
import { paths, useNavigation } from "@/features/shell";
import { StageRoot } from "@/features/stage";
import { SecondFactorScreen } from "./second-factor-screen";

/**
 * Ligar o código troca o cookie, e o Next refaz o painel na hora: sem lembrar como ele começou, a tela de ajustes
 * tomaria o lugar dos códigos de recuperação, que só aparecem uma vez. Por isso quem encerra é a pessoa.
 */
export function SecondFactorGate({ isMissing, children }: { isMissing: boolean; children: ReactNode }) {
  const navigation = useNavigation();
  const [isTurningOn, setTurningOn] = useState(isMissing);
  if (!isTurningOn) return children;
  const enter = () => {
    navigation.replace(paths.today);
    setTurningOn(false);
  };
  return (
    <StageRoot sweeps={false}>
      <SecondFactorScreen onDone={enter} />
    </StageRoot>
  );
}
