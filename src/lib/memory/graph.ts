import type { MemoryKind, MemoryRecord } from "./types";

export type GraphNode = {
  id: string;
  type: "core" | "category" | "record";
  label: string;
  kind?: MemoryKind;
  category?: string;
  x: number;
  y: number;
  z: number;
};

/** trunk: núcleo→categoria · category: categoria→registro · link: vínculo manual · tag: etiqueta em comum */
export type GraphEdge = { a: string; b: string; type: "trunk" | "category" | "link" | "tag" };

export const categoryNodeId = (name: string) => `cat:${name}`;

/** Sem acentos e minúsculo, para busca e comparação de etiquetas. */
export const normalizeText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

function searchableText(r: MemoryRecord): string {
  const blocks = [...(r.content.steps ?? []), ...(r.content.sections ?? [])];
  return normalizeText(
    [
      r.title,
      r.summary,
      r.category,
      ...r.tags,
      r.content.objective,
      r.content.owner,
      r.content.notes,
      r.content.body,
      ...blocks.flatMap((b) => [b.title, b.text]),
      ...r.attachments.map((a) => a.name),
    ]
      .filter(Boolean)
      .join(" "),
  );
}

/** Busca por todas as palavras, em qualquer parte do registro. */
export function matchesQuery(r: MemoryRecord, query: string): boolean {
  const words = normalizeText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = searchableText(r);
  return words.every((w) => text.includes(w));
}

/** Ponto i de n espalhado de forma uniforme numa esfera (espiral de Fibonacci). */
function spherePoint(i: number, n: number): [number, number, number] {
  if (n <= 1) return [1, 0, 0];
  const y = (1 - (i / (n - 1)) * 2) * 0.82;
  const r = Math.sqrt(1 - y * y);
  const theta = i * Math.PI * (3 - Math.sqrt(5));
  return [Math.cos(theta) * r, y, Math.sin(theta) * r];
}

export function buildGraph(records: MemoryRecord[]): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes: GraphNode[] = [{ id: "core", type: "core", label: "Memória", x: 0, y: 0, z: 0 }];
  const edges: GraphEdge[] = [];
  const categories = [...new Set(records.map((r) => r.category))].sort((a, b) => a.localeCompare(b));

  categories.forEach((name, ci) => {
    const [hx, hy, hz] = spherePoint(ci, categories.length);
    const hub = categoryNodeId(name);
    nodes.push({ id: hub, type: "category", label: name, category: name, x: hx, y: hy, z: hz });
    edges.push({ a: "core", b: hub, type: "trunk" });

    const members = records
      .filter((r) => r.category === name)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    const spread = 0.5 + Math.min(0.25, members.length * 0.015);
    members.forEach((r, i) => {
      const [dx, dy, dz] = spherePoint(i + 0.5, members.length + 1);
      nodes.push({
        id: r.id,
        type: "record",
        label: r.title,
        kind: r.kind,
        category: name,
        x: hx * 1.35 + dx * spread,
        y: hy * 1.35 + dy * spread,
        z: hz * 1.35 + dz * spread,
      });
      edges.push({ a: hub, b: r.id, type: "category" });
    });
  });

  const seen = new Set<string>();
  const connect = (a: string, b: string, type: "link" | "tag") => {
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (a === b || seen.has(key)) return;
    seen.add(key);
    edges.push({ a, b, type });
  };
  const ids = new Set(records.map((r) => r.id));
  records.forEach((r) => r.linkedIds.forEach((other) => ids.has(other) && connect(r.id, other, "link")));
  records.forEach((r, i) => {
    const tags = new Set(r.tags.map(normalizeText));
    records.slice(i + 1).forEach((o) => {
      if (o.tags.some((t) => tags.has(normalizeText(t)))) connect(r.id, o.id, "tag");
    });
  });

  return { nodes, edges };
}
