"use client";

import { createContext, use, type ComponentPropsWithRef, type MouseEvent, type ReactNode } from "react";
import type { Path } from "./paths";

export interface Navigation {
  /** Onde estamos, com a busca e sem o `#` da demonstração. */
  path: string;
  /** O endereço que vai no `href`. */
  href(to: Path): string;
  push(to: Path): void;
  replace(to: Path): void;
  back(): void;
  /** Busca de novo o `initial` da tela aberta. */
  refresh(): void;
  prefetch(to: Path): void;
}

const NavigationContext = createContext<Navigation | null>(null);

export function NavigationProvider({ navigation, children }: { navigation: Navigation; children: ReactNode }) {
  return <NavigationContext value={navigation}>{children}</NavigationContext>;
}

export function useNavigation(): Navigation {
  const navigation = use(NavigationContext);
  if (!navigation) throw new Error("Falta um NavigationProvider acima desta tela.");
  return navigation;
}

interface LinkProps extends Omit<ComponentPropsWithRef<"a">, "href"> {
  to: Path;
}

const opensElsewhere = (event: MouseEvent<HTMLAnchorElement>) =>
  event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

export function Link({ to, onClick, onPointerEnter, onFocus, ...props }: LinkProps) {
  const navigation = useNavigation();
  return (
    <a
      {...props}
      href={navigation.href(to)}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || opensElsewhere(event) || props.target) return;
        event.preventDefault();
        navigation.push(to);
      }}
      onPointerEnter={(event) => {
        onPointerEnter?.(event);
        navigation.prefetch(to);
      }}
      onFocus={(event) => {
        onFocus?.(event);
        navigation.prefetch(to);
      }}
    />
  );
}
