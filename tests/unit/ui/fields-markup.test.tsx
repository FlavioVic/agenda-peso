import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Confirm, DateField, DigitsField, Disclosure, NO_DATE, SearchField, Switch, TextField } from "@/features/ui";

const html = (node: ReactNode) => renderToStaticMarkup(node).replaceAll("\u00a0", " ");
const count = (text: string, piece: string | RegExp) => text.match(new RegExp(piece, "g"))?.length ?? 0;
const nothing = () => {};

describe("escrever", () => {
  test("nome ligado ao campo, dica e problema na mesma linha", () => {
    const field = (problem: string | null) =>
      html(<TextField label="Nome" hint="Como no documento." problem={problem} value="" onChange={nothing} />);
    expect(field(null)).toMatch(/<label for="([^"]+)"[^>]*>Nome<\/label>[\s\S]*<input id="\1"/);
    expect(field(null)).toContain("Como no documento.");
    expect(field("Falta o nome.")).toMatch(/aria-describedby="([^"]+)"[^>]*aria-invalid="true"[\s\S]*<p id="\1"/);
    expect(field("Falta o nome.")).not.toContain("Como no documento.");
  });

  test("data tem três campos com nome, dentro de um grupo com nome", () => {
    const names = { day: "Dia", month: "Mês", year: "Ano" };
    const page = html(<DateField isBirthday label="Nascimento" names={names} value={NO_DATE} onChange={nothing} />);
    expect(page).toContain("Nascimento</legend>");
    expect(page.match(/autoComplete="[^"]+"/gi)?.map((found) => found.split('"')[1])).toEqual([
      "bday-day",
      "bday-month",
      "bday-year",
    ]);
  });

  test("quatro números são um campo só para quem ouve", () => {
    const page = html(<DigitsField label="4 últimos números" length={4} value="56" onChange={nothing} />);
    expect(count(page, "<input")).toBe(1);
    expect(count(page, /<span[^>]*aria-hidden="true"/)).toBe(4);
  });

  test("limpar só existe quando há o que limpar", () => {
    const search = (value: string) =>
      html(<SearchField label="Nome" clear="Limpar" value={value} onChange={nothing} />);
    expect(search("")).not.toContain("Limpar");
    expect(search("Ana")).toContain('aria-label="Limpar"');
  });
});

describe("abrir e ligar", () => {
  test("fechado, some do teclado e do leitor de tela", () => {
    const page = html(
      <Disclosure open="Ler tudo" close="Fechar">
        Texto
      </Disclosure>,
    );
    expect(page).toMatch(
      /<button[^>]*aria-expanded="false"[^>]*aria-controls="([^"]+)"[\s\S]*<div id="\1"[^>]*inert=""/,
    );
  });

  test("confirmar pergunta no lugar, com os dois caminhos por extenso", () => {
    const page = html(
      <Confirm
        open="Cancelar"
        question="Cancelar a consulta?"
        confirm="Cancelar a consulta"
        keep="Deixar marcada"
        onConfirm={nothing}
      />,
    );
    expect(page).toMatch(/role="group"[^>]*aria-labelledby="([^"]+)"[\s\S]*<p id="\1"[^>]*>Cancelar a consulta\?/);
    expect(page).not.toContain("dialog");
  });

  test("alternador é um switch de verdade", () => {
    const page = html(<Switch label="Fechar em feriado" isOn isWaiting onChange={nothing} />);
    expect(page).toMatch(/<input[^>]*type="checkbox"[^>]*role="switch"[^>]*aria-busy="true"[^>]*checked=""/);
  });
});
