import { BookOpen, StickyNote, Workflow, type LucideIcon } from "lucide-react";
import type { MemoryKind } from "@/lib/memory/types";

export const KINDS: Record<
  MemoryKind,
  { label: string; hint: string; icon: LucideIcon; dot: string; soft: string; token: string }
> = {
  manual: {
    label: "Manual / Instruções",
    hint: "Seções para consulta rápida",
    icon: BookOpen,
    dot: "bg-memory-manual",
    soft: "bg-memory-manual/15",
    token: "--memory-manual",
  },
  processo: {
    label: "Processos",
    hint: "Etapas, fotos e detalhes opcionais",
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

export const KIND_ORDER: MemoryKind[] = ["processo", "manual", "nota"];
