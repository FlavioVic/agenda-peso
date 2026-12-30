import { AccessDenied } from "@/application/access";
import { paths, type Gateways } from "@/features/shell";
import { signInFor } from "@/features/sign-in/destination";
import { forgetOldNotes, setOwnDevice } from "@/features/staff/shell/own-device";
import { browserStorage } from "@/infrastructure/memory";
import { currentPath, leaveTo } from "./hash-navigation";
import { createPractice } from "./practice";

const [page = ""] = window.location.href.split("#");

/** Quem hospeda a pasta dentro de um quadro diz aqui o endereço de fora: o do quadro não se manda a ninguém. */
const outside = document.querySelector<HTMLMetaElement>('meta[name="agenda-peso:address"]')?.content;

export const storage = browserStorage();
export const practice = createPractice({
  storage,
  address: (path) => `${page}#${path}`,
  shareable: outside ? (path) => `${outside}${path}` : undefined,
  // O nome deste arquivo leva o resumo do conteúdo dele: programa novo, nome novo.
  version: new URL(import.meta.url).pathname.split("/").at(-1) ?? "",
});

/** Sessão encerrada leva para a entrada, como no servidor. A tela que perguntou sai sem mostrar erro. */
const orSignIn =
  <Input extends unknown[], Output>(method: (...input: Input) => Promise<Output>) =>
  async (...input: Input): Promise<Output> => {
    try {
      return await method(...input);
    } catch (error) {
      if (!(error instanceof AccessDenied)) throw error;
      const path = currentPath();
      return leaveTo(path.startsWith(paths.today) ? signInFor(path) : paths.signIn);
    }
  };

const { patient, staff } = practice.gateways;
forgetOldNotes();

/** Entrar muda também o que o aparelho pode guardar da anotação, e isso só o navegador sabe fazer. */
const signIn: Gateways["staff"]["signIn"] = async (input) => {
  const result = await staff.signIn(input);
  if (result.ok && result.value === "signed_in") setOwnDevice(input.trustDevice);
  return result;
};

const recoverPassword: Gateways["staff"]["recoverPassword"] = async (input) => {
  const result = await staff.recoverPassword(input);
  if (result.ok && result.value === "signed_in") setOwnDevice(false);
  return result;
};

/** O único lugar que escolhe quem responde às telas. */
export const gateways: Gateways = {
  patient,
  staff: Object.assign({}, ...Object.entries(staff).map(([name, method]) => ({ [name]: orSignIn(method) })), {
    signIn,
    recoverPassword,
  }),
};

export const intakePdf = orSignIn(practice.intakePdf);
export const patientCopy = orSignIn(practice.patientCopy);
