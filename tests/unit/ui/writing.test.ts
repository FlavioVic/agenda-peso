import { describe, expect, test } from "vitest";
import { cleanPhone, parsePhone } from "@/domain/patient/phone";
import { readClock } from "@/features/ui/clock-text";
import { dayOf, isComplete, NO_DATE, partsOf, readPasted, wrongParts } from "@/features/ui/date-parts";
import { cleanNumber } from "@/features/ui/number";
import { maskPhone } from "@/features/ui/phone";
import { tie } from "@/features/ui/tie";
import { caretAfter, readEdit } from "@/features/ui/use-mask";

describe("telefone", () => {
  test.each([
    ["", ""],
    ["1", "1"],
    ["11", "11"],
    ["119", "11 9"],
    ["1191234", "11 9123-4"],
    ["1132654321", "11 3265-4321"],
    ["11912345678", "11 91234-5678"],
  ])("%s aparece como %s", (digits, shown) => {
    expect(maskPhone(digits)).toBe(shown);
  });

  test.each([
    ["5511912345678", "11912345678"],
    ["011912345678", "11912345678"],
    ["55991234567", "55991234567"],
    ["119123456789", "11912345678"],
  ])("%s colado vira %s", (pasted, kept) => {
    expect(cleanPhone(pasted)).toBe(kept);
  });

  test("um dígito a mais num celular de Santa Maria não vira o fixo de outra pessoa", () => {
    const whole = "55992345678";
    for (const extra of "0123456789") {
      expect(cleanPhone(whole + extra, whole)).toBe(whole);
      expect(parsePhone(whole + extra)).toBeNull();
    }
  });

  test("quem escreve o 55 do país à mão também chega ao número certo", () => {
    const typed = [..."5511912345678"].reduce((before, digit) => cleanPhone(before + digit, before), "");
    expect(typed).toBe("11912345678");
  });
});

describe("cursor na máscara", () => {
  test.each([
    ["11 91234-5678", 0, 0],
    ["11 91234-5678", 2, 2],
    ["11 91234-5678", 3, 4],
    ["11 91234-5678", 8, 10],
    ["11 9", 11, 4],
  ])("em %s, depois de %i dígitos, fica em %i", (shown, digits, caret) => {
    expect(caretAfter(shown, digits)).toBe(caret);
  });

  test("apagar o traço apaga o dígito antes dele", () => {
    const edit = { typed: "11 912345678", caret: 8, before: "11912345678", isErasing: true };
    expect(readEdit(edit)).toEqual({ digits: "1191235678", position: 6 });
  });

  test("apagar um dígito apaga só ele", () => {
    const edit = { typed: "11 9123-5678", caret: 7, before: "11912345678", isErasing: true };
    expect(readEdit(edit)).toEqual({ digits: "1191235678", position: 6 });
  });

  test("escrever no meio mantém o cursor no meio", () => {
    const edit = { typed: "11 991234-567", caret: 5, before: "1191234567", isErasing: false };
    expect(readEdit(edit)).toEqual({ digits: "11991234567", position: 4 });
  });
});

describe("número", () => {
  test.each([
    ["68.5", 1, "68,5"],
    ["68,55", 1, "68,5"],
    ["68,5 kg", 1, "68,5"],
    ["1,2,3", 2, "1,23"],
    ["172,4", 0, "172"],
    ["68,", 1, "68,"],
  ])("%s com %i casa vira %s", (typed, decimals, kept) => {
    expect(cleanNumber(typed, decimals)).toBe(kept);
  });
});

describe("hora escrita", () => {
  test.each([
    ["8", 480],
    ["8h", 480],
    ["830", 510],
    ["8:30", 510],
    ["8h30", 510],
    ["17h30", 1050],
    ["1730", 1050],
    ["24h", 1440],
  ])("%s é hora", (typed, minutes) => {
    expect(readClock(typed)).toBe(minutes);
  });

  test.each(["", "25", "8h75", "24h30", "oito"])("%s não é hora", (typed) => {
    expect(readClock(typed)).toBeNull();
  });
});

describe("data em três campos", () => {
  test("vai e volta sem perder nada", () => {
    expect(dayOf(partsOf("1980-03-12"))).toBe("1980-03-12");
    expect(partsOf(null)).toEqual(NO_DATE);
  });

  test("falta pedaço, não é data", () => {
    expect(dayOf({ day: "12", month: "3", year: "198" })).toBeNull();
    expect(dayOf({ day: "2", month: "3", year: "1980" })).toBe("1980-03-02");
  });

  test.each(["12/03/1980", "12 3 1980", "1980-03-12", "12031980"])("%s colado enche os três", (text) => {
    expect(readPasted(text)).toEqual({ day: "12", month: "03", year: "1980" });
  });

  test.each(["12/03/80", "12", "março de 1980"])("%s colado não vira data adivinhada", (text) => {
    expect(readPasted(text)).toBeNull();
  });

  test("a marca do problema cai no que falta, ou na data inteira", () => {
    expect(wrongParts({ day: "31", month: "", year: "1980" })).toEqual(["month"]);
    expect(wrongParts({ day: "31", month: "02", year: "80" })).toEqual(["year"]);
    expect(wrongParts({ day: "31", month: "02", year: "1980" })).toEqual(["day", "month", "year"]);
    expect(wrongParts(NO_DATE)).toEqual(["day", "month", "year"]);
  });

  test("só passa para o próximo campo quando não cabe mais nada", () => {
    expect([isComplete("day", "3"), isComplete("day", "4"), isComplete("day", "31")]).toEqual([false, true, true]);
    expect([isComplete("month", "1"), isComplete("month", "2")]).toEqual([false, true]);
    expect([isComplete("year", "198"), isComplete("year", "1980")]).toEqual([false, true]);
  });
});

test("o que se lê de uma vez não quebra no meio", () => {
  expect(tie("Terça, 12 de janeiro, às 17h30")).toBe("Terça, 12\u00a0de\u00a0janeiro, às\u00a017h30");
  expect(tie("No 11 91234-5678")).toBe("No 11\u00a091234-5678");
});
