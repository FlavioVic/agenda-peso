// @vitest-environment jsdom
import { act, type ReactNode, useState } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import {
  ChooseMany,
  ChooseOne,
  DateField,
  DigitsField,
  LongField,
  PhoneField,
  SearchField,
  Switch,
  TextField,
} from "@/features/ui";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
vi.stubGlobal("CSS", { supports: () => true });

const awake: Root[] = [];
afterEach(async () => {
  for (const root of awake.splice(0)) await act(async () => root.unmount());
  document.body.replaceChildren();
});

/** A página chega pronta do servidor, a pessoa mexe, e só então o programa acorda. */
async function wakesUpAfter(touch: (host: HTMLElement) => void, screen: ReactNode) {
  const host = document.body.appendChild(document.createElement("div"));
  host.innerHTML = renderToString(screen);
  touch(host);
  await act(async () => void awake.push(hydrateRoot(host, screen)));
  return host;
}

function Kept<Value>({
  first,
  heard,
  children,
}: {
  first: Value;
  heard: (value: Value) => void;
  children: (value: Value, keep: (value: Value) => void) => ReactNode;
}) {
  const [value, setValue] = useState(first);
  return children(value, (next) => {
    heard(next);
    setValue(next);
  });
}

const types = (typed: string) => (host: HTMLElement) => {
  host.querySelector<HTMLInputElement | HTMLTextAreaElement>("input, textarea")!.value = typed;
};

const FIELDS = {
  "a senha do gerenciador": [TextField, "minha senha", "minha senha"],
  "a queixa num campo comprido": [LongField, "cansaço", "cansaço"],
  "o WhatsApp": [PhoneField, "11 98888-7777", "11988887777"],
} as const;

for (const [what, [Field, typed, kept]] of Object.entries(FIELDS)) {
  test(`${what} escrita antes de a página acordar não se perde`, async () => {
    const heard = vi.fn();
    const host = await wakesUpAfter(
      types(typed),
      <Kept first="" heard={heard}>
        {(value, keep) => <Field label="Campo" value={value} onChange={keep} />}
      </Kept>,
    );
    expect(heard.mock.calls).toEqual([[kept]]);
    expect(host.querySelector<HTMLInputElement>("input, textarea")!.value).toBe(typed);
  });
}

test("a busca, o código e a data também contam o que já tinham dentro", async () => {
  const [search, code, birth] = [vi.fn(), vi.fn(), vi.fn()];
  await wakesUpAfter(
    types("ana"),
    <Kept first="" heard={search}>
      {(value, keep) => <SearchField label="Nome" clear="Limpar" value={value} onChange={keep} />}
    </Kept>,
  );
  await wakesUpAfter(
    types("7777"),
    <Kept first="" heard={code}>
      {(value, keep) => <DigitsField label="Código" length={4} value={value} onChange={keep} />}
    </Kept>,
  );
  await wakesUpAfter(
    (host) => ["12", "3", "1990"].forEach((part, index) => (host.querySelectorAll("input")[index]!.value = part)),
    <Kept first={{ day: "", month: "", year: "" }} heard={birth}>
      {(value, keep) => (
        <DateField label="Quando?" names={{ day: "Dia", month: "Mês", year: "Ano" }} value={value} onChange={keep} />
      )}
    </Kept>,
  );
  expect(search.mock.calls).toEqual([["ana"]]);
  expect(code.mock.calls).toEqual([["7777"]]);
  expect(birth.mock.calls).toEqual([[{ day: "12", month: "3", year: "1990" }]]);
});

test("o que se marcou cedo fica marcado", async () => {
  const [one, many, turned] = [vi.fn(), vi.fn(), vi.fn()];
  const options = [
    { id: "sim", label: "Sim" },
    { id: "nao", label: "Não" },
  ] as const;
  const marks = (index: number) => (host: HTMLElement) => {
    host.querySelectorAll("input")[index]!.checked = true;
  };
  await wakesUpAfter(marks(1), <ChooseOne legend="Bebe?" options={options} value="sim" onChange={one} />);
  await wakesUpAfter(marks(0), <ChooseMany legend="Quais?" options={options} values={[]} onToggle={many} />);
  await wakesUpAfter(marks(0), <Switch label="Avisar" isOn={false} onChange={turned} />);
  expect(one.mock.calls).toEqual([["nao"]]);
  expect(many.mock.calls).toEqual([["sim"]]);
  expect(turned.mock.calls).toEqual([[true]]);
});

test("quem não mexeu em nada não dispara nada", async () => {
  const heard = vi.fn();
  await wakesUpAfter(
    () => {},
    <>
      <TextField label="Nome" value="Ana" onChange={heard} />
      <PhoneField label="WhatsApp" value="11988887777" onChange={heard} />
      <LongField label="Notas" value={"uma\r\nduas"} onChange={heard} />
      <ChooseOne legend="Bebe?" options={[{ id: "sim", label: "Sim" }]} value="sim" onChange={heard} />
      <Switch label="Avisar" isOn onChange={heard} />
    </>,
  );
  expect(heard).not.toHaveBeenCalled();
});
