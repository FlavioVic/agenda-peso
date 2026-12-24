"use client";

import { CrashScreen } from "@/features/system";

export default function TableError({ retry }: { retry: () => void }) {
  return <CrashScreen onRetry={retry} />;
}
