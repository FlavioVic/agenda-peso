import type { ComponentProps } from "react";
import type { Screen } from "@/features/ui";

export type ScreenView = Omit<ComponentProps<typeof Screen>, "id">;

/** O aviso só ocupa lugar quando existe: aqui ele é raro, e a linha vazia empurraria o que importa. */
export const said = (status: string | null) => (status === null ? {} : { status });
