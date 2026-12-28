import { useMemo, useState } from "react";
import { BrainCircuit, LayoutGrid, Network, Paperclip, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MemoryEditor } from "@/components/memory/MemoryEditor";
import { MemoryReader } from "@/components/memory/MemoryReader";
import { NeuralNetwork } from "@/components/memory/NeuralNetwork";
import { KINDS, KIND_ORDER } from "@/components/memory/kinds";
import { buildGraph, matchesQuery } from "@/lib/memory/graph";
import type { MemoryKind, MemoryRecord } from "@/lib/memory/types";
import { useMemoryRecords } from "@/lib/memory/useMemory";

const ALL = "__all__";

export function MemoryModule() {
  const { data, isLoading, error, refetch } = useMemoryRecords();
  const records = useMemo(() => data ?? [], [data]);
  const [view, setView] = useState<"rede" | "lista">("rede");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<MemoryKind | null>(null);
  const [category, setCategory] = useState(ALL);
  const [openId, setOpenId] = useState<string | null>(null);
  /** undefined = fechado · null = novo · id = edição */
  const [editing, setEditing] = useState<string | null | undefined>(undefined);

  const graph = useMemo(() => buildGraph(records), [records]);
  const categories = useMemo(
    () => [...new Set(records.map((r) => r.category))].sort((a, b) => a.localeCompare(b)),
    [records],
  );
  const activeCategory = categories.includes(category) ? category : ALL;
  const filtering = !!query.trim() || kind !== null || activeCategory !== ALL;
  const results = records.filter(
    (r) =>
      (!kind || r.kind === kind) &&
      (activeCategory === ALL || r.category === activeCategory) &&
      matchesQuery(r, query),
  );
  const highlight = filtering ? new Set(results.map((r) => r.id)) : null;
  const open = records.find((r) => r.id === openId) ?? null;
  const editingRecord = editing ? (records.find((r) => r.id === editing) ?? null) : null;

  const clear = () => {
    setQuery("");
    setKind(null);
    setCategory(ALL);
  };

  const card = (r: MemoryRecord) => {
    const { icon: Icon, label, soft, dot } = KINDS[r.kind];
    return (
      <button
        key={r.id}
        type="button"
        onClick={() => setOpenId(r.id)}
        className="group relative flex flex-col gap-3 overflow-hidden rounded-2xl border border-border bg-card p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lg"
      >
        <span className={`absolute inset-y-0 left-0 w-1 ${dot}`} />
        <span className="flex items-center gap-2">
          <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${soft}`}>
            <Icon className="h-4 w-4" />
          </span>
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          {r.attachments.length > 0 && (
            <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
              <Paperclip className="h-3.5 w-3.5" /> {r.attachments.length}
            </span>
          )}
        </span>
        <span>
          <span className="block font-semibold leading-snug">{r.title}</span>
          {r.summary && (
            <span className="mt-1 line-clamp-2 text-sm text-muted-foreground">{r.summary}</span>
          )}
        </span>
        <span className="mt-auto flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {r.tags.slice(0, 3).map((t) => (
            <span key={t} className="rounded-full bg-muted px-2 py-0.5">
              #{t}
            </span>
          ))}
          <span className="ml-auto">{new Date(r.updatedAt).toLocaleDateString("pt-BR")}</span>
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Memória</h1>
          <p className="text-sm text-muted-foreground">
            Como fazer cada processo da empresa, em um só lugar.
          </p>
        </div>
        <Button className="rounded-xl" onClick={() => setEditing(null)}>
          <Plus className="mr-1.5 h-4 w-4" /> Novo registro
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Buscar na Memória"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Como faço para…"
            className="h-10 rounded-xl border-border bg-card pl-9"
          />
        </div>
        <Select value={activeCategory} onValueChange={setCategory}>
          <SelectTrigger aria-label="Categoria" className="h-10 w-48 rounded-xl bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas as categorias</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex rounded-xl border border-border bg-card p-1">
          {(
            [
              ["rede", "Rede neural", Network],
              ["lista", "Lista", LayoutGrid],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              aria-pressed={view === key}
              onClick={() => setView(key)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                view === key ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {KIND_ORDER.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(kind === k ? null : k)}
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              kind === k ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-muted"
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${KINDS[k].dot}`} />
            {KINDS[k].label}
            <span className="opacity-60">{records.filter((r) => r.kind === k).length}</span>
          </button>
        ))}
        {filtering && (
          <button type="button" onClick={clear} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <X className="h-3.5 w-3.5" /> Limpar filtros ({results.length} de {records.length})
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="h-[60vh] animate-pulse rounded-3xl bg-muted" />
      ) : error ? (
        <div className="rounded-3xl border border-border bg-card p-10 text-center">
          <p className="text-sm text-muted-foreground">Não foi possível carregar os registros.</p>
          <Button variant="outline" className="mt-3 rounded-xl" onClick={() => void refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : records.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-12 text-center">
          <BrainCircuit className="mx-auto h-10 w-10 text-muted-foreground" />
          <p className="mt-3 font-semibold">A Memória ainda está vazia</p>
          <p className="text-sm text-muted-foreground">Registre o primeiro processo da empresa.</p>
          <Button className="mt-4 rounded-xl" onClick={() => setEditing(null)}>
            Criar primeiro registro
          </Button>
        </div>
      ) : view === "rede" ? (
        <div className="space-y-3">
          <NeuralNetwork
            nodes={graph.nodes}
            edges={graph.edges}
            highlight={highlight}
            onSelectRecord={setOpenId}
            onSelectCategory={(name) => setCategory(activeCategory === name ? ALL : name)}
          />
          {filtering &&
            (results.length ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{results.map(card)}</div>
            ) : (
              <p className="text-center text-sm text-muted-foreground">Nenhum registro encontrado.</p>
            ))}
        </div>
      ) : results.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Nenhum registro encontrado.</p>
      ) : (
        <div className="space-y-6">
          {categories
            .filter((c) => results.some((r) => r.category === c))
            .map((c) => (
              <section key={c} className="space-y-2">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{c}</h2>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {results.filter((r) => r.category === c).map(card)}
                </div>
              </section>
            ))}
        </div>
      )}

      {open && editing === undefined && (
        <MemoryReader
          record={open}
          records={records}
          onClose={() => setOpenId(null)}
          onOpen={setOpenId}
          onEdit={() => setEditing(open.id)}
        />
      )}
      {editing !== undefined && (editing === null || editingRecord) && (
        <MemoryEditor
          record={editingRecord}
          records={records}
          onClose={() => setEditing(undefined)}
          onSaved={(id) => {
            setEditing(undefined);
            setOpenId(id);
          }}
        />
      )}
    </div>
  );
}
