import { BookOpen, ListOrdered, StickyNote, Workflow, type LucideIcon } from "lucide-react";
import type { MemoryKind } from "@/lib/memory/types";

export const KINDS: Record<
  MemoryKind,
  { label: string; hint: string; icon: LucideIcon; dot: string; soft: string; token: string }
> = {
  passo_a_passo: {
    label: "Passo a passo",
    hint: "Etapas numeradas, com fotos",
    icon: ListOrdered,
    dot: "bg-memory-passo",
    soft: "bg-memory-passo/15",
    token: "--memory-passo",
  },
  manual: {
    label: "Manual / Instruções",
    hint: "Seções para consulta rápida",
    icon: BookOpen,
    dot: "bg-memory-manual",
    soft: "bg-memory-manual/15",
    token: "--memory-manual",
  },
  processo: {
    label: "Processo",
    hint: "Objetivo, responsável e fluxo",
    icon: Workflow,
    dot: "bg-memory-processo",
    soft: "bg-memory-processo/15",
    token: "--memory-processo",
  },
  nota: {
    label: "Informação livre",
    hint: "Qualquer anotação útil",
    icon: StickyNote,
    dot: "bg-memory-nota",
    soft: "bg-memory-nota/20",
    token: "--memory-nota",
  },
};

export const KIND_ORDER: MemoryKind[] = ["passo_a_passo", "manual", "processo", "nota"];
