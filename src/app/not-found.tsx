import type { Metadata } from "next";
import { system } from "@/content/system";
import { StageRoot } from "@/features/stage";
import { NotFoundScreen } from "@/features/system";

export const metadata: Metadata = { title: system.notFound.title };

export default function NotFound() {
  return (
    <StageRoot sweeps={false}>
      <NotFoundScreen />
    </StageRoot>
  );
}
