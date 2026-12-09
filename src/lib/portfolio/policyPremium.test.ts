import { describe, expect, it } from "vitest";
import { netPremiumError, policyCommissionPreview } from "./policyPremium";

describe("prêmio líquido na edição", () => {
  it("calcula a comissão sobre o líquido e não sobre o total", () => {
    expect(policyCommissionPreview("Auto", 4744.35, 4000, 10)).toBe(400);
  });
  it("não permite líquido maior que o total para ramos gerais", () => {
    expect(netPremiumError("Auto", 4744.35, 4744.36)).toBeDefined();
    expect(netPremiumError("Auto", 4744.35, 4744.35)).toBeUndefined();
  });
  it("exige líquido positivo para ramos gerais", () => {
    expect(netPremiumError("Auto", 4744.35, 0)).toBeDefined();
    expect(netPremiumError("Auto", 4744.35, -1)).toBeDefined();
    expect(netPremiumError("Auto", 4744.35, 4000)).toBeUndefined();
  });
  it("preserva o prêmio mensal como alternativa para Saúde sem líquido", () => {
    expect(policyCommissionPreview("Saúde", 1000, 0, 10)).toBe(100);
    expect(policyCommissionPreview("Saúde", 1000, 800, 10)).toBe(80);
    expect(netPremiumError("Saúde", 1000, 0)).toBeUndefined();
  });
});