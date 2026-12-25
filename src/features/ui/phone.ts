/** "11 91234-5678", conforme cresce. */
export function maskPhone(digits: string) {
  const [area, local] = [digits.slice(0, 2), digits.slice(2)];
  if (!local) return area;
  const cut = local.length > 8 ? 5 : 4;
  return `${area} ${local.length > cut ? `${local.slice(0, cut)}-${local.slice(cut)}` : local}`;
}
