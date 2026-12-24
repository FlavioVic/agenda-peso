/**
 * Entrega um arquivo feito na hora. Página dentro de outra pode não ter licença para baixar, e o navegador recusa em
 * silêncio. Por isso quem hospeda pode assumir a entrega: escuta `agenda-peso:save` e chama `respondWith`.
 */
export interface SaveDetail {
  file: File;
  respondWith(saved: Promise<unknown>): void;
}

/** `unsure`: dentro de outra página não há como saber se o arquivo desceu. */
export type Outcome = "saved" | "unsure" | "failed";

export async function save(load: () => Promise<File | null>): Promise<Outcome | "missing"> {
  try {
    const file = await load();
    if (!file) return "missing";
    let handled: Promise<unknown> | undefined;
    const respondWith = (saved: Promise<unknown>) => (handled = saved);
    window.dispatchEvent(new CustomEvent<SaveDetail>("agenda-peso:save", { detail: { file, respondWith } }));
    if (handled) {
      await handled;
      return "saved";
    }
    await download(file);
    return window.self === window.top ? "saved" : "unsure";
  } catch {
    return "failed";
  }
}

const FORGET_AFTER = 60_000;

async function download(file: File) {
  const link = document.createElement("a");
  link.download = file.name;
  link.href = await localAddress(file);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), FORGET_AFTER);
}

async function localAddress(file: File): Promise<string> {
  try {
    return URL.createObjectURL(file);
  } catch {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }
}

interface FollowOptions {
  /** Como buscar o arquivo de um endereço, ou nulo quando ele é de uma tela. */
  findFile(path: string): (() => Promise<File | null>) | null;
  opensTabs: boolean;
  onProblem(outcome: Exclude<Awaited<ReturnType<typeof save>>, "saved">): void;
}

/**
 * Link para arquivo baixa sem sair da tela, como faria com um servidor do outro lado. Sem depósito, uma aba nova
 * começaria outro consultório: aí todo link do produto abre nesta mesma aba.
 */
export function followLinks({ findFile, opensTabs, onProblem }: FollowOptions): () => void {
  let isBusy = false;
  const [page] = window.location.href.split("#");
  const follow = async (event: MouseEvent) => {
    const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>("a[href]");
    if (!link || !link.hash || link.href.split("#")[0] !== page) return;
    const load = findFile(link.hash.slice(1));
    if (!load) {
      if (!opensTabs) link.removeAttribute("target");
      return;
    }
    event.preventDefault();
    if (isBusy) return;
    isBusy = true;
    link.ariaBusy = "true";
    const outcome = await save(load);
    link.ariaBusy = null;
    isBusy = false;
    if (outcome !== "saved") onProblem(outcome);
  };
  // Na descida, antes de a navegação das telas ver o toque.
  document.addEventListener("click", follow, { capture: true });
  return () => document.removeEventListener("click", follow, { capture: true });
}
