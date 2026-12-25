import { expect, test } from "vitest";
import { intakeOptions } from "@/content/intake";
import { optionsOf } from "@/domain/intake/fields";
import { inReadingOrder, isMild } from "@/features/intake/reading-order";

const ids = inReadingOrder(optionsOf("conditions").map((id) => ({ id }))).map(({ id }) => id);

test("todas continuam na lista, com a saída primeiro e as comuns logo depois", () => {
  expect([...ids].sort()).toEqual([...optionsOf("conditions")].sort());
  expect(ids.slice(0, 3)).toEqual(["none", "hypertension", "diabetes"]);
});

test('atrás de "Ver mais" só fica o que é leve', () => {
  expect(ids.filter(isMild).map((id) => intakeOptions.conditions[id])).toEqual([
    "Pré-diabetes",
    "Tireoide",
    "Gastrite ou refluxo",
    "Anemia",
    "Outro problema",
  ]);
});
