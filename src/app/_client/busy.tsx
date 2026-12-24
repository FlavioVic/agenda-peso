"use client";

import { useRouter } from "next/navigation";
import { system } from "@/content/system";
import { CrashScreen } from "@/features/system";

/** Pedidos demais deste endereço de rede. Não é defeito, então diz quanto esperar. */
export function Busy() {
  const router = useRouter();
  return <CrashScreen hint={system.tooManyRequests} onRetry={() => router.refresh()} />;
}
