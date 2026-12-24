import { Font } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { brandFont } from "@/infrastructure/pdf/fonts";
import { printable } from "@/infrastructure/pdf/printable";

describe("texto do paciente no papel", () => {
  it.each([
    ["Metformina 850 mg 😊", "Metformina 850\u00A0mg"],
    ["👍🏽 tudo bem 🇧🇷", "tudo bem"],
    ["💊", "?"],
    ["", ""],
    ["75 μg", "75\u00A0µg"],
    ["glicose ≥ 126", "glicose >= 126"],
    ["Ştefan Łukasz Kovač", "Stefan Lukasz Kovac"],
    ["Clínica Boa®", "Clínica Boa®"],
    ["sinto д", "sinto ?"],
    ["pa\u0303o", "pão"],
    ["arroz \n\n \n feijão", "arroz\nfeijão"],
  ])("%j vira %j", (typed, printed) => {
    expect(printable(typed)).toBe(printed);
  });

  it("a fonte embutida desenha, nos três pesos, tudo o que passa pelo filtro", async () => {
    const fontFamily = brandFont();
    const latin = Array.from({ length: 0x2200 }, (_, code) => String.fromCodePoint(code)).filter(
      (sign) => sign.trim() && !/\p{C}/u.test(sign) && printable(`a${sign}`) === `a${sign}`,
    );
    expect(latin.length).toBeGreaterThan(180);
    for (const fontWeight of [300, 400, 700]) {
      await Font.load({ fontFamily, fontWeight });
      const data = Font.getFont({ fontFamily, fontWeight })?.data;
      const missing = latin.filter((sign) => !data?.hasGlyphForCodePoint(sign.codePointAt(0) ?? 0));
      expect(missing, String(fontWeight)).toEqual([]);
    }
  });
});
