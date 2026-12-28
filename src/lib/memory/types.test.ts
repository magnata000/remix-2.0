import { describe, expect, it } from "vitest";
import { normalizeMemoryKind } from "./types";

describe("Estilo único Processos", () => {
  it("trata o antigo Passo a passo como Processo", () => {
    expect(normalizeMemoryKind("passo_a_passo")).toBe("processo");
  });

  it("mantém os Processos existentes no mesmo estilo", () => {
    expect(normalizeMemoryKind("processo")).toBe("processo");
  });

  it("preserva os outros estilos", () => {
    expect(normalizeMemoryKind("manual")).toBe("manual");
    expect(normalizeMemoryKind("nota")).toBe("nota");
  });
});