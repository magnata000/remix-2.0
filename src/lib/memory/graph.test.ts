import { describe, expect, it } from "vitest";
import { buildGraph, categoryNodeId, matchesQuery } from "./graph";
import type { MemoryRecord } from "./types";

const record = (patch: Partial<MemoryRecord> & { id: string }): MemoryRecord => ({
  kind: "manual",
  title: patch.id,
  summary: "",
  category: "Sinistro",
  tags: [],
  content: {},
  linkedIds: [],
  createdBy: "u1",
  updatedBy: null,
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  attachments: [],
  ...patch,
});

describe("Memória", () => {
  it("conecta registros por categoria, etiqueta em comum e vínculo manual, sem duplicar", () => {
    const { edges } = buildGraph([
      record({ id: "a", tags: ["Auto"], linkedIds: ["b", "inexistente"] }),
      record({ id: "b", tags: ["auto"] }),
      record({ id: "c", category: "Comercial", tags: ["AUTO"] }),
    ]);
    const between = edges
      .filter((e) => e.type === "link" || e.type === "tag")
      .map((e) => `${e.a}-${e.b}:${e.type}`);
    expect(between).toEqual(["a-b:link", "a-c:tag", "b-c:tag"]);
    expect(edges).toContainEqual({ a: categoryNodeId("Sinistro"), b: "a", type: "category" });
  });

  it("busca dentro do conteúdo, ignorando acentos", () => {
    const r = record({
      id: "x",
      content: { steps: [{ id: "1", title: "Abrir sinistro", text: "Pedir o boletim de ocorrência" }] },
    });
    expect(matchesQuery(r, "ocorrencia BOLETIM")).toBe(true);
    expect(matchesQuery(r, "consórcio")).toBe(false);
  });
});
