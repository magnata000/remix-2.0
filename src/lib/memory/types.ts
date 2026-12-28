export const MEMORY_BUCKET = "memory-attachments";
export const MAX_FILE_MB = 20;

export type MemoryKind = "passo_a_passo" | "manual" | "processo" | "nota";

/** Passo de um passo a passo / processo, ou seção de um manual. */
export type MemoryBlock = { id: string; title: string; text: string };

export type MemoryContent = {
  /** Passo a passo e Processo. */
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
