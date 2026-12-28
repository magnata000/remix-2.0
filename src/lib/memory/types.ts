export const MEMORY_BUCKET = "memory-attachments";
export const MAX_FILE_MB = 20;

export type MemoryKind = "manual" | "processo" | "nota";

/** Registros antigos continuam legíveis sem alterar seu conteúdo ou anexos. */
export function normalizeMemoryKind(kind: MemoryKind | "passo_a_passo"): MemoryKind {
  return kind === "passo_a_passo" ? "processo" : kind;
}

/** Passo de um passo a passo / processo, ou seção de um manual. */
export type MemoryBlock = { id: string; title: string; text: string };

export type MemoryContent = {
  /** Processos. */
  steps?: MemoryBlock[];
  /** Manual / Instruções. */
  sections?: MemoryBlock[];
  /** Processo. */
  objective?: string;
  owner?: string;
  notes?: string;
  /** Nota livre. */
  body?: string;
};

export type MemoryAttachment = {
  id: string;
  recordId: string;
  stepId: string | null;
  name: string;
  mime: string;
  sizeKB: number;
  storagePath: string;
};

export type MemoryRecord = {
  id: string;
  kind: MemoryKind;
  title: string;
  summary: string;
  category: string;
  tags: string[];
  content: MemoryContent;
  linkedIds: string[];
  createdBy: string;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  attachments: MemoryAttachment[];
};

export type MemoryInput = {
  id?: string;
  kind: MemoryKind;
  title: string;
  summary: string;
  category: string;
  tags: string[];
  content: MemoryContent;
  linkedIds: string[];
};
