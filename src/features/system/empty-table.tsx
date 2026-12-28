"use client";

import type { ReactNode } from "react";
import { system } from "@/content/system";
import { paths } from "@/features/shell";
import { Stage } from "@/features/stage";
import { Button, ButtonLink, Screen } from "@/features/ui";

interface EmptyTableProps {
  id: string;
  title: string;
  hint: string;
  action?: ReactNode;
}

/** Quando não há o que mostrar, a mesa está vazia no fim da tarde. */
const EmptyTable = (props: EmptyTableProps) => (
  <Stage state={{ scene: "empty", minutes: 1020 }}>
    <Screen {...props} />
  </Stage>
);

export const NotFoundScreen = () => (
  <EmptyTable
    id="not-found"
    title={system.notFound.title}
    hint={system.notFound.hint}
    action={
      <ButtonLink wide to={paths.home}>
        {system.notFound.home}
      </ButtonLink>
    }
  />
);

interface CrashScreenProps {
  /** Quando se sabe o que houve: pedidos demais. */
  hint?: string;
  onRetry: () => void;
}

export const CrashScreen = ({ hint = system.crash.hint, onRetry }: CrashScreenProps) => (
  <EmptyTable
    id="crash"
    title={system.crash.title}
    hint={hint}
    action={
      <Button wide onClick={onRetry}>
        {system.retry}
      </Button>
    }
  />
);
