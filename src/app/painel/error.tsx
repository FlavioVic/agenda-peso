"use client";

import { system } from "@/content/system";
import { Page } from "@/features/staff/shell";
import { Button } from "@/features/ui";

export default function PanelError({ retry }: { retry: () => void }) {
  return (
    <Page id="crash" title={system.crash.title} hint={system.crash.hint}>
      <Button onClick={retry}>{system.retry}</Button>
    </Page>
  );
}
