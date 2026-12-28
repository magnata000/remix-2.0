import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, FileText, ImagePlus, Paperclip, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { matchesQuery } from "@/lib/memory/graph";
import {
  MAX_FILE_MB,
  type MemoryAttachment,
  type MemoryBlock,
  type MemoryKind,
  type MemoryRecord,
} from "@/lib/memory/types";
import { useMemoryMutations, type PendingFile } from "@/lib/memory/useMemory";
import { KINDS, KIND_ORDER } from "./kinds";

const emptyBlock = (): MemoryBlock => ({ id: crypto.randomUUID(), title: "", text: "" });
const field = "mt-1.5 rounded-xl border-0 bg-muted";

function clipboardFiles(e: React.ClipboardEvent): File[] {
  const stamp = new Date();
  const time = `${String(stamp.getHours()).padStart(2, "0")}h${String(stamp.getMinutes()).padStart(2, "0")}`;
  return Array.from(e.clipboardData.items).flatMap((it, i) => {
    const f = it.kind === "file" ? it.getAsFile() : null;
    if (!f) return [];
    if (!f.type.startsWith("image/") || f.name !== "image.png") return [f];
    return [new File([f], `print_${time}${i ? `_${i}` : ""}.png`, { type: f.type })];
  });
}

export function MemoryEditor({
  record,
  records,
  onClose,
  onSaved,
}: {
  /** null = novo registro. */
  record: MemoryRecord | null;
  records: MemoryRecord[];
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const { saveRecord } = useMemoryMutations();
  const [kind, setKind] = useState<MemoryKind>(record?.kind ?? "passo_a_passo");
  const [title, setTitle] = useState(record?.title ?? "");
  const [summary, setSummary] = useState(record?.summary ?? "");
  const [category, setCategory] = useState(record?.category ?? "");
  const [tags, setTags] = useState(record?.tags.join(", ") ?? "");
  const [steps, setSteps] = useState<MemoryBlock[]>(
    record?.content.steps?.length ? record.content.steps : [emptyBlock()],
  );
  const [sections, setSections] = useState<MemoryBlock[]>(
    record?.content.sections?.length ? record.content.sections : [emptyBlock()],
  );
  const [objective, setObjective] = useState(record?.content.objective ?? "");
  const [owner, setOwner] = useState(record?.content.owner ?? "");
  const [notes, setNotes] = useState(record?.content.notes ?? "");
  const [body, setBody] = useState(record?.content.body ?? "");
  const [linked, setLinked] = useState<string[]>(record?.linkedIds ?? []);
  const [linkQuery, setLinkQuery] = useState("");
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);

  const previews = useRef<string[]>([]);
  useEffect(() => () => previews.current.forEach(URL.revokeObjectURL), []);

  const categories = useMemo(
    () => [...new Set(records.map((r) => r.category))].sort((a, b) => a.localeCompare(b)),
    [records],
  );
  const linkable = records.filter((r) => r.id !== record?.id && matchesQuery(r, linkQuery));
  const existing = (record?.attachments ?? []).filter((a) => !removed.includes(a.id));

  const addFiles = (list: File[], stepId: string | null = null) => {
    const ok = list.filter((f) => {
      if (f.size <= MAX_FILE_MB * 1024 * 1024) return true;
      toast.error(`"${f.name}" passa de ${MAX_FILE_MB} MB e não foi adicionado.`);
      return false;
    });
    setFiles((prev) => [
      ...prev,
      ...ok.map((file) => {
        const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
        if (previewUrl) previews.current.push(previewUrl);
        return { key: crypto.randomUUID(), file, stepId, previewUrl };
      }),
    ]);
  };

  const onPaste = (e: React.ClipboardEvent) => {
    const list = clipboardFiles(e);
    if (!list.length) return;
    e.preventDefault();
    const stepId = (e.target as HTMLElement).closest<HTMLElement>("[data-step]")?.dataset["step"];
    addFiles(list, stepId ?? null);
    toast.success(list.length > 1 ? "Arquivos colados" : "Arquivo colado");
  };

  const fileChip = (name: string, preview: string | null, onRemove: () => void, key: string) => (
    <div key={key} className="flex items-center gap-2 rounded-xl bg-muted py-1 pl-1 pr-2 text-xs">
      {preview ? (
        <img src={preview} alt="" className="h-9 w-9 rounded-lg object-cover" />
      ) : (
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-card">
          <FileText className="h-4 w-4 text-muted-foreground" />
        </span>
      )}
      <span className="max-w-[160px] truncate">{name}</span>
      <button type="button" aria-label={`Remover ${name}`} onClick={onRemove}>
        <X className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
      </button>
    </div>
  );

  const chipsFor = (match: (stepId: string | null) => boolean) => [
    ...existing
      .filter((a: MemoryAttachment) => match(a.stepId))
      .map((a) => fileChip(a.name, null, () => setRemoved((r) => [...r, a.id]), a.id)),
    ...files
      .filter((f) => match(f.stepId))
      .map((f) =>
        fileChip(
          f.file.name,
          f.previewUrl,
          () => setFiles((list) => list.filter((x) => x.key !== f.key)),
          f.key,
        ),
      ),
  ];

  const usesSteps = kind === "passo_a_passo" || kind === "processo";
  const usedStepIds = new Set(usesSteps ? steps.map((s) => s.id) : []);

  const blockList = (
    blocks: MemoryBlock[],
    setBlocks: (b: MemoryBlock[]) => void,
    noun: "Passo" | "Seção",
  ) => {
    const patch = (id: string, p: Partial<MemoryBlock>) =>
      setBlocks(blocks.map((b) => (b.id === id ? { ...b, ...p } : b)));
    const swap = (i: number, j: number) => {
      const next = [...blocks];
      const a = next[i];
      const b = next[j];
      if (!a || !b) return;
      next[i] = b;
      next[j] = a;
      setBlocks(next);
    };
    return (
      <div className="space-y-3">
        {blocks.map((b, i) => (
          <div key={b.id} data-step={noun === "Passo" ? b.id : undefined} className="flex gap-3">
            <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground text-sm font-semibold text-background">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1 space-y-2 rounded-2xl border border-border p-3">
              <div className="flex items-center gap-1">
                <Input
                  aria-label={`Título: ${noun} ${i + 1}`}
                  placeholder={noun === "Passo" ? "O que fazer neste passo" : "Título da seção"}
                  value={b.title}
                  onChange={(e) => patch(b.id, { title: e.target.value })}
                  className="h-9 min-w-0 flex-1 rounded-xl border-0 bg-muted font-medium"
                />
                <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label="Mover para cima" disabled={i === 0} onClick={() => swap(i, i - 1)}>
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label="Mover para baixo" disabled={i === blocks.length - 1} onClick={() => swap(i, i + 1)}>
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label={`Remover ${noun.toLowerCase()}`} disabled={blocks.length === 1} onClick={() => setBlocks(blocks.filter((x) => x.id !== b.id))}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <Textarea
                aria-label={`Descrição: ${noun} ${i + 1}`}
                placeholder="Explique com detalhes para quem nunca fez"
                rows={noun === "Passo" ? 2 : 4}
                value={b.text}
                onChange={(e) => patch(b.id, { text: e.target.value })}
                className="rounded-xl border-0 bg-muted"
              />
              {noun === "Passo" && (
                <div className="flex flex-wrap items-center gap-2">
                  {chipsFor((id) => id === b.id)}
                  <label className="flex cursor-pointer items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
                    <ImagePlus className="h-3.5 w-3.5" /> Foto deste passo
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="sr-only"
                      onChange={(e) => {
                        addFiles(Array.from(e.target.files ?? []), b.id);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              )}
            </div>
          </div>
        ))}
        <Button type="button" variant="outline" className="w-full rounded-xl border-dashed" onClick={() => setBlocks([...blocks, emptyBlock()])}>
          <Plus className="mr-1.5 h-4 w-4" /> Adicionar {noun.toLowerCase()}
        </Button>
      </div>
    );
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Informe o título do registro.");
      return;
    }
    const filled = (list: MemoryBlock[]) =>
      list.filter(
        (b) =>
          b.title.trim() ||
          b.text.trim() ||
          files.some((f) => f.stepId === b.id) ||
          existing.some((a) => a.stepId === b.id),
      );
    const content =
      kind === "passo_a_passo"
        ? { steps: filled(steps) }
        : kind === "manual"
          ? { sections: filled(sections) }
          : kind === "processo"
            ? { objective, owner, notes, steps: filled(steps) }
            : { body };
    try {
      const result = await saveRecord.mutateAsync({
        input: {
          ...(record ? { id: record.id } : {}),
          kind,
          title: title.trim(),
          summary: summary.trim(),
          category: category.trim() || "Geral",
          tags: [...new Set(tags.split(",").map((t) => t.trim()).filter(Boolean))],
          content,
          linkedIds: linked,
        },
        files,
        removedIds: removed,
      });
      if (result.failed.length)
        toast.error(`Registro salvo, mas não foi possível enviar: ${result.failed.join(", ")}`);
      else toast.success(record ? "Registro atualizado" : "Registro guardado na Memória");
      onSaved(result.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar.");
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !saveRecord.isPending && onClose()}>
      <DialogContent
        className="flex max-h-[92vh] max-w-3xl flex-col gap-0 p-0"
        onPaste={onPaste}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="border-b border-border px-5 py-4 text-left">
          <DialogTitle>{record ? "Editar registro" : "Novo registro"}</DialogTitle>
          <DialogDescription>
            Escreva como se fosse explicar para alguém que nunca fez.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Estilo do registro">
              {KIND_ORDER.map((k) => {
                const { icon: Icon, label, hint, soft } = KINDS[k];
                return (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={kind === k}
                    onClick={() => setKind(k)}
                    className={`rounded-2xl border p-3 text-left transition ${
                      kind === k ? "border-foreground ring-1 ring-foreground" : "border-border hover:bg-muted"
                    }`}
                  >
                    <span className={`mb-2 flex h-8 w-8 items-center justify-center rounded-xl ${soft}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="block text-sm font-semibold leading-tight">{label}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>
                  </button>
                );
              })}
            </div>

            <div>
              <Label htmlFor="mem-title" className="text-xs text-muted-foreground">Título *</Label>
              <Input id="mem-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Como abrir um sinistro de Auto" maxLength={200} className={field} />
            </div>
            <div>
              <Label htmlFor="mem-summary" className="text-xs text-muted-foreground">Resumo</Label>
              <Textarea id="mem-summary" value={summary} onChange={(e) => setSummary(e.target.value)} rows={2} maxLength={600} placeholder="Quando usar este registro" className={field} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="mem-category" className="text-xs text-muted-foreground">Categoria</Label>
                <Input id="mem-category" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Geral" maxLength={60} className={field} />
                {categories.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {categories.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCategory(c)}
                        className={`rounded-full px-2.5 py-0.5 text-xs ${category === c ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:text-foreground"}`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <Label htmlFor="mem-tags" className="text-xs text-muted-foreground">Etiquetas (separe por vírgula)</Label>
                <Input id="mem-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="sinistro, auto" className={field} />
              </div>
            </div>

            {kind === "processo" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="mem-objective" className="text-xs text-muted-foreground">Objetivo</Label>
                  <Textarea id="mem-objective" rows={2} value={objective} onChange={(e) => setObjective(e.target.value)} className={field} />
                </div>
                <div>
                  <Label htmlFor="mem-owner" className="text-xs text-muted-foreground">Área ou função responsável</Label>
                  <Input id="mem-owner" value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Ex.: Pós-venda" maxLength={200} className={field} />
                </div>
              </div>
            )}
            {usesSteps && blockList(steps, setSteps, "Passo")}
            {kind === "manual" && blockList(sections, setSections, "Seção")}
            {kind === "processo" && (
              <div>
                <Label htmlFor="mem-notes" className="text-xs text-muted-foreground">Observações e pontos de atenção</Label>
                <Textarea id="mem-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={field} />
              </div>
            )}
            {kind === "nota" && (
              <div>
                <Label htmlFor="mem-body" className="text-xs text-muted-foreground">Conteúdo</Label>
                <Textarea id="mem-body" rows={10} value={body} onChange={(e) => setBody(e.target.value)} className={field} />
              </div>
            )}

            <div>
              <Label className="text-xs text-muted-foreground">Fotos e documentos</Label>
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  addFiles(Array.from(e.dataTransfer.files));
                }}
                className={`mt-1.5 flex cursor-pointer flex-col items-center gap-1 rounded-2xl border border-dashed p-4 text-center text-sm transition ${dragOver ? "border-foreground bg-accent" : "border-border hover:bg-muted"}`}
              >
                <Paperclip className="h-5 w-5 text-muted-foreground" />
                <span className="font-medium">Clique, arraste ou cole um print (Ctrl+V)</span>
                <span className="text-xs text-muted-foreground">Imagens, PDF, planilhas e outros, até {MAX_FILE_MB} MB cada</span>
                <input
                  type="file"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    addFiles(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {chipsFor((id) => !id || !usedStepIds.has(id))}
              </div>
            </div>

            {records.some((r) => r.id !== record?.id) && (
              <div>
                <Label htmlFor="mem-links" className="text-xs text-muted-foreground">
                  Conectar a outros registros {linked.length > 0 && `(${linked.length})`}
                </Label>
                <Input id="mem-links" value={linkQuery} onChange={(e) => setLinkQuery(e.target.value)} placeholder="Buscar registro" className={field} />
                <div className="mt-2 max-h-36 space-y-1 overflow-y-auto">
                  {linkable.map((r) => (
                    <label key={r.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
                      <Checkbox
                        checked={linked.includes(r.id)}
                        onCheckedChange={(v) =>
                          setLinked((l) => (v === true ? [...l, r.id] : l.filter((x) => x !== r.id)))
                        }
                      />
                      <span className={`h-2 w-2 shrink-0 rounded-full ${KINDS[r.kind].dot}`} />
                      <span className="truncate">{r.title}</span>
                      <span className="ml-auto shrink-0 text-xs text-muted-foreground">{r.category}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
            <Button type="button" variant="ghost" className="rounded-xl" onClick={onClose} disabled={saveRecord.isPending}>
              Cancelar
            </Button>
            <Button type="submit" className="rounded-xl" disabled={saveRecord.isPending}>
              {saveRecord.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
