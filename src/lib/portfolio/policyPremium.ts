/** Preview only; financial ledgers remain managed by the official finance engine. */
export function policyCommissionPreview(branch: string, total: number, net: number, pct: number) {
  const base = branch === "Saúde" ? net || total : net;
  return (base * pct) / 100;
}

export function netPremiumError(branch: string, total: number, net: number): string | undefined {
  if (branch === "Saúde") return undefined;
  if (net <= 0) return "Prêmio líquido deve ser maior que zero";
  if (total > 0 && net > total) return "Prêmio líquido não pode ser maior que o total";
  return undefined;
}