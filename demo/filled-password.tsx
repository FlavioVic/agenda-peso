import { useEffect, useRef, type ReactNode } from "react";
import { DEMO_ACCESS } from "@/fixtures/demo-access";

/** Quem abre este link não tem de onde saber a senha: ela já vem escrita, como o gerenciador de senhas faria. */
export function FilledPassword({ children }: { children: ReactNode }) {
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const field = place.current?.querySelector<HTMLInputElement>('input[type="password"]');
    if (!field || field.value) return;
    // O React só percebe a mudança que passa pelo campo do navegador.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field, DEMO_ACCESS.staff.password);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }, []);
  return (
    <div ref={place} style={{ display: "contents" }}>
      {children}
    </div>
  );
}
