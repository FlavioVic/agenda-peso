/** "11 91234-5678", conforme cresce. */
export function formatPhone(digits: string) {
  const [area, local] = [digits.slice(0, 2), digits.slice(2)];
  if (!local) return area;
  const cut = local.length > 8 ? 5 : 4;
  return `${area} ${local.length > cut ? `${local.slice(0, cut)}-${local.slice(cut)}` : local}`;
}

/** Tira o 55 e o zero que vêm quando a pessoa cola o número da agenda. */
export function cleanPhone(digits: string) {
  const national = digits.length > 11 && digits.startsWith("55") ? digits.slice(2) : digits;
  return national.replace(/^0+/, "").slice(0, 11);
}
