import { foldText } from "../patient/name";

/**
 * Nome genérico, marca e o erro de escrita mais comum, sem acento e em minúsculas. Nome que a lista não conhece
 * passa sem aviso: por isso o texto da pessoa sempre aparece inteiro no relatório.
 */
const NAMES = {
  /** Insulinas, sulfonilureias e glinidas: as que podem baixar demais a glicose. */
  hypoglycemic:
    "insulina, insulinas, nph, glargina, degludeca, detemir, lispro, asparte, glulisina, humulin, novolin, " +
    "novorapid, novo rapid, humalog, apidra, fiasp, kirsty, admelog, afrezza, novomix, novo mix, lantus, " +
    "toujeo, basaglar, glargilin, veluxus, semglee, glatus, levemir, tresiba, xultophy, xutophy, glibenclamida, " +
    "gliburida, gliclazida, glimepirida, glipizida, clorpropamida, diabinese, repaglinida, nateglinida, " +
    "posprand, prandin, ryzodeg, soliqua, lyumjev, insuman, daonil, diamicron, azukon, amaryl, minidiab, " +
    "glucovance, meritor, glivance, novonorm, starlix, insolina, ensulina, glicazida",
  warfarin: "varfarina, warfarina, warfarin, marevan, coumadin, marevam",
  levothyroxine: "levotiroxina, puran, euthyrox, synthroid, levoid, levotirosina, puram",
  /** Sozinha ou escondida em associação. */
  metformin:
    "metformina, xigduo, galvus met, galvusmet, janumet, meritor, nesina met, glivance, glifage, glucophage, " +
    "glucoformin, dimefor, glucovance, synjardy, jentadueto, kombiglyze, trayenta duo, metiformina, metfomina",
  /** Injetáveis e comprimido. A Anvisa aprova nomes novos todo mês: rever a cada seis meses. */
  glp1:
    "semaglutida, liraglutida, dulaglutida, exenatida, tirzepatida, ozempic, wegovy, rybelsus, extensior, " +
    "poviztra, ozivy, semavy, owozy, zempneo, seemasun, orsema, semaclique, ylumec, embeltah, sevema, olire, " +
    "lirux, liraclick, aribet, lyrza, wylovol, xultophy, xutophy, trulicity, mounjaro, saxenda, victoza, " +
    "byetta, lixisenatida, soliqua, retatrutida, zepbound, ozempique, monjaro, munjaro",
} as const;

export type MedicationClass = keyof typeof NAMES;

/** Quem tem resistência à insulina não usa insulina. */
const NOT_A_MEDICATION = /resisten(cia|te) (a )?insulina/g;

/** A dose pode vir colada, como em "NPH20", mas outra letra não: "puramente" não é Puran escrito errado. */
const PATTERNS = Object.fromEntries(
  Object.entries(NAMES).map(([name, list]) => [name, new RegExp(`\\b(${list.replaceAll(", ", "|")})(?![a-z])`)]),
) as Record<MedicationClass, RegExp>;

export const mentions = (text: string, medication: MedicationClass) =>
  PATTERNS[medication].test(foldText(text).replace(NOT_A_MEDICATION, " "));
