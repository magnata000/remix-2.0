import { useState } from "react";
import { toast } from "sonner";
import { Download, FileText, Pencil, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ImageThumb } from "@/components/shared/ImageViewer";
import { useRole } from "@/lib/auth/roleStore";
import { useTeam } from "@/lib/team/teamStore";
import type { MemoryAttachment, MemoryBlock, MemoryRecord } from "@/lib/memory/types";
import { downloadAttachment, useAttachmentUrls, useMemoryMutations } from "@/lib/memory/useMemory";
import { KINDS } from "./kinds";

export function MemoryReader({
  record,
  records,
  onClose,
  onOpen,
  onEdit,
}: {
  record: MemoryRecord;
  records: MemoryRecord[];
  onClose: () => void;
  onOpen: (id: string) => void;
  onEdit: () => void;
}) {
  const { userId, isAdmin } = useRole();
  const { members } = useTeam();
  const { deleteRecord } = useMemoryMutations();
  const [confirm, setConfirm] = useState(false);
  const urls = useAttachmentUrls(record.attachments.map((a) => a.storagePath)).data ?? {};

  const canEdit = isAdmin || record.createdBy === userId;
  const nameOf = (id: string | null) => members.find((m) => m.id === id)?.name ?? "Equipe";
  const { icon: Icon, label, soft } = KINDS[record.kind];
  const c = record.content;
  const blocks = record.kind === "manual" ? (c.sections ?? []) : (c.steps ?? []);
  const showsBlocks = record.kind !== "nota";
  const inBlock = new Set(
    record.kind === "passo_a_passo" || record.kind === "processo" ? blocks.map((b) => b.id) : [],
  );
  const loose = record.attachments.filter((a) => !a.stepId || !inBlock.has(a.stepId));
  const connected = records.filter(
    (r) => r.id !== record.id && (record.linkedIds.includes(r.id) || r.linkedIds.includes(record.id)),
  );

  const files = (list: MemoryAttachment[]) => {
    const images = list.filter((a) => a.mime.startsWith("image/"));
    const docs = list.filter((a) => !a.mime.startsWith("image/"));
    return (
      <div className="space-y-2">
        {images.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {images.map((a) => {
              const url = urls[a.storagePath];
              return url ? (
                <ImageThumb key={a.id} src={url} name={a.name} />
              ) : (
                <div key={a.id} className="h-24 w-32 animate-pulse rounded-lg bg-muted" />
              );
            })}
          </div>
        )}
        {docs.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() =>
              downloadAttachment(a.storagePath, a.name).catch(() =>
                toast.error("Não foi possível baixar o arquivo."),
              )
            }
            className="flex w-full items-center gap-3 rounded-xl border border-border p-2.5 text-left text-sm hover:bg-muted"
          >
            <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{a.name}</span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {a.sizeKB >= 1024 ? `${(a.sizeKB / 1024).toFixed(1)} MB` : `${a.sizeKB} KB`}
            </span>
            <Download className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        ))}
      </div>
    );
  };

  const heading = "text-xs font-semibold uppercase tracking-wider text-muted-foreground";

  const timeline = (list: MemoryBlock[]) => (
    <ol className="space-y-0">
      {list.map((b, i) => (
        <li key={b.id} className="relative flex gap-3 pb-5 last:pb-0">
          {i < list.length - 1 && <span className="absolute bottom-0 left-4 top-8 w-px bg-border" />}
          <span className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${soft}`}>
            {i + 1}
          </span>
          <div className="min-w-0 flex-1 space-y-2 pt-1">
            {b.title && <p className="font-semibold leading-snug">{b.title}</p>}
            {b.text && <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/80">{b.text}</p>}
            {files(record.attachments.filter((a) => a.stepId === b.id))}
          </div>
        </li>
      ))}
    </ol>
  );

  return (
    <>
      <Sheet open onOpenChange={(o) => !o && onClose()}>
        <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-2xl">
          <SheetHeader className="space-y-3 border-b border-border p-6 text-left">
            <div className="flex flex-wrap items-center gap-2 pr-8">
              <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${soft}`}>
                <Icon className="h-3.5 w-3.5" /> {label}
              </span>
              <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">{record.category}</span>
            </div>
            <SheetTitle className="text-2xl font-bold leading-tight">{record.title}</SheetTitle>
            <SheetDescription className={record.summary ? "text-sm" : "sr-only"}>
              {record.summary || `Registro da Memória: ${record.title}`}
            </SheetDescription>
            <p className="text-xs text-muted-foreground">
              Criado por {nameOf(record.createdBy)} · atualizado em{" "}
              {new Date(record.updatedAt).toLocaleDateString("pt-BR")}
              {record.updatedBy && record.updatedBy !== record.createdBy && ` por ${nameOf(record.updatedBy)}`}
            </p>
            {canEdit && (
              <div className="flex gap-2">
                <Button size="sm" className="rounded-xl" onClick={onEdit}>
                  <Pencil className="mr-1.5 h-3.5 w-3.5" /> Editar
                </Button>
                <Button size="sm" variant="outline" className="rounded-xl" onClick={() => setConfirm(true)}>
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Excluir
                </Button>
              </div>
            )}
          </SheetHeader>

          <div className="space-y-6 p-6">
            {record.kind === "processo" && (c.objective || c.owner) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {c.objective && (
                  <div className={`rounded-2xl p-4 ${soft}`}>
                    <p className={heading}>Objetivo</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm">{c.objective}</p>
                  </div>
                )}
                {c.owner && (
                  <div className="rounded-2xl bg-muted p-4">
                    <p className={heading}>Responsável</p>
                    <p className="mt-1 text-sm">{c.owner}</p>
                  </div>
                )}
              </div>
            )}

            {showsBlocks && record.kind !== "manual" && blocks.length > 0 && timeline(blocks)}

            {record.kind === "manual" &&
              blocks.map((s) => (
                <section key={s.id} className="space-y-1.5">
                  {s.title && <h3 className="text-base font-semibold">{s.title}</h3>}
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/80">{s.text}</p>
                </section>
              ))}

            {record.kind === "nota" && c.body && (
              <p className="whitespace-pre-wrap text-sm leading-relaxed">{c.body}</p>
            )}

            {record.kind === "processo" && c.notes && (
              <div className="rounded-2xl border border-warning/40 bg-warning/10 p-4">
                <p className={heading}>Pontos de atenção</p>
                <p className="mt-1 whitespace-pre-wrap text-sm">{c.notes}</p>
              </div>
            )}

            {loose.length > 0 && (
              <section className="space-y-2">
                <h3 className={heading}>Fotos e documentos</h3>
                {files(loose)}
              </section>
            )}

            {record.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {record.tags.map((t) => (
                  <span key={t} className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">
                    #{t}
                  </span>
                ))}
              </div>
            )}

            {connected.length > 0 && (
              <section className="space-y-2">
                <h3 className={heading}>Conexões</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {connected.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onOpen(r.id)}
                      className="flex items-center gap-2 rounded-xl border border-border p-3 text-left text-sm font-medium hover:bg-muted"
                    >
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${KINDS[r.kind].dot}`} />
                      <span className="min-w-0 truncate">{r.title}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir “{record.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              O registro e todos os seus anexos serão apagados. Não é possível desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                deleteRecord.mutate(record.id, {
                  onSuccess: () => {
                    toast.success("Registro excluído");
                    onClose();
                  },
                  onError: (e) => toast.error(e.message),
                })
              }
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
