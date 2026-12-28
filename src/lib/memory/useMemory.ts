import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import {
  addMemoryAttachment,
  deleteMemory,
  listMemory,
  removeMemoryAttachment,
  saveMemory,
} from "./memory.functions";
import { MEMORY_BUCKET, type MemoryInput } from "./types";

export type PendingFile = { key: string; file: File; stepId: string | null; previewUrl: string | null };

const KEY = ["memory"] as const;

export function useMemoryRecords() {
  const list = useServerFn(listMemory);
  return useQuery({ queryKey: KEY, queryFn: () => list() });
}

/** Links temporários (15 min) dos anexos, assinados com a sessão do próprio usuário. */
export function useAttachmentUrls(paths: string[]) {
  return useQuery({
    queryKey: ["memory-urls", ...paths],
    enabled: paths.length > 0,
    staleTime: 10 * 60 * 1000,
    refetchInterval: 10 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from(MEMORY_BUCKET)
        .createSignedUrls(paths, 15 * 60);
      if (error) throw new Error(error.message);
      const out: Record<string, string> = {};
      data.forEach((s) => {
        if (s.path && s.signedUrl) out[s.path] = s.signedUrl;
      });
      return out;
    },
  });
}

export async function downloadAttachment(path: string, name: string) {
  const { data, error } = await supabase.storage
    .from(MEMORY_BUCKET)
    .createSignedUrl(path, 60, { download: name });
  if (error) throw new Error(error.message);
  const a = document.createElement("a");
  a.href = data.signedUrl;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function useMemoryMutations() {
  const queryClient = useQueryClient();
  const save = useServerFn(saveMemory);
  const remove = useServerFn(deleteMemory);
  const addAtt = useServerFn(addMemoryAttachment);
  const removeAtt = useServerFn(removeMemoryAttachment);
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });

  const saveRecord = useMutation({
    mutationFn: async ({
      input,
      files,
      removedIds,
    }: {
      input: MemoryInput;
      files: PendingFile[];
      removedIds: string[];
    }) => {
      const { id } = await save({ data: input });
      const failed: string[] = [];
      for (const pending of files) {
        const safe = pending.file.name
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${id}/${crypto.randomUUID()}-${safe}`;
        const mime = pending.file.type || "application/octet-stream";
        try {
          const { error } = await supabase.storage
            .from(MEMORY_BUCKET)
            .upload(path, pending.file, { contentType: mime, upsert: false });
          if (error) throw new Error(error.message);
          await addAtt({
            data: {
              recordId: id,
              stepId: pending.stepId,
              name: pending.file.name,
              mime,
              sizeKB: Math.max(1, Math.round(pending.file.size / 1024)),
              storagePath: path,
            },
          });
        } catch {
          failed.push(pending.file.name);
        }
      }
      for (const attId of removedIds) await removeAtt({ data: { id: attId } });
      return { id, failed };
    },
    onSettled: refresh,
  });

  const deleteRecord = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSettled: refresh,
  });

  return { saveRecord, deleteRecord };
}
