"use client";

import { StageRoot } from "@/features/stage";
import { CrashScreen } from "@/features/system";

/** Para o que quebra num layout de dentro, como o do painel com o banco fora do ar. */
export default function RootError({ retry }: { retry: () => void }) {
  return (
    <StageRoot sweeps={false}>
      <CrashScreen onRetry={retry} />
    </StageRoot>
  );
}
