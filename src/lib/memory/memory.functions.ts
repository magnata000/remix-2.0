import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { MEMORY_BUCKET, normalizeMemoryKind, type MemoryContent, type MemoryRecord } from "./types";

// Todas as operações usam o cliente do próprio usuário: a RLS decide quem vê, edita e exclui.

const block = z.object({
  id: z.string().min(1).max(64),
  title: z.string().max(300),
  text: z.string().max(20000),
});

const recordInput = z.object({
  id: z.string().uuid().optional(),
  kind: z.enum(["passo_a_passo", "manual", "processo", "nota"]).transform(normalizeMemoryKind),
  title: z.string().trim().min(1, "Informe o título").max(200),
  summary: z.string().trim().max(600),
  category: z.string().trim().min(1, "Informe a categoria").max(60),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  content: z.object({
    steps: z.array(block).max(80).optional(),
    sections: z.array(block).max(80).optional(),
    objective: z.string().max(4000).optional(),
    owner: z.string().max(200).optional(),
    notes: z.string().max(8000).optional(),
    body: z.string().max(40000).optional(),
  }),
  linkedIds: z.array(z.string().uuid()).max(60),
});

const PAGE = 500;

export const listMemory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MemoryRecord[]> => {
    const { supabase } = context;

    const readRecords = async () => {
      const out = [];
      for (;;) {
        const { data, error } = await supabase
          .from("memory_records")
          .select("*")
          .order("updated_at", { ascending: false })
          .order("id")
          .range(out.length, out.length + PAGE - 1);
        if (error) throw new Error(error.message);
        if (!data.length) return out;
        out.push(...data);
      }
    };
    const readAttachments = async () => {
      const out = [];
      for (;;) {
        const { data, error } = await supabase
          .from("memory_attachments")
          .select("*")
          .order("created_at")
          .order("id")
          .range(out.length, out.length + PAGE - 1);
        if (error) throw new Error(error.message);
        if (!data.length) return out;
        out.push(...data);
      }
    };

    const [records, attachments] = await Promise.all([readRecords(), readAttachments()]);
    return records.map((r) => ({
      id: r.id,
      kind: normalizeMemoryKind(r.kind as MemoryRecord["kind"] | "passo_a_passo"),
      title: r.title,
      summary: r.summary,
      category: r.category,
      tags: r.tags,
      content: (r.content ?? {}) as MemoryContent,
      linkedIds: r.linked_ids,
      createdBy: r.created_by,
      updatedBy: r.updated_by,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      attachments: attachments
        .filter((a) => a.record_id === r.id)
        .map((a) => ({
          id: a.id,
          recordId: a.record_id,
          stepId: a.step_id,
          name: a.name,
          mime: a.mime,
          sizeKB: a.size_kb,
          storagePath: a.storage_path,
        })),
    }));
  });

export const saveMemory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => recordInput.parse(d))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    const { supabase, userId } = context;
    const row = {
      kind: data.kind,
      title: data.title,
      summary: data.summary,
      category: data.category,
      tags: data.tags,
      content: data.content as Json,
      linked_ids: data.linkedIds,
    };
    if (data.id) {
      const { data: updated, error } = await supabase
        .from("memory_records")
        .update(row)
        .eq("id", data.id)
        .select("id")
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!updated) throw new Error("Apenas o autor ou um administrador pode editar este registro.");
      return updated;
    }
    const { data: created, error } = await supabase
      .from("memory_records")
      .insert({ ...row, created_by: userId })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return created;
  });

export const deleteMemory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: files } = await supabase
      .from("memory_attachments")
      .select("storage_path")
      .eq("record_id", data.id);
    // Arquivos primeiro: a permissão de apagá-los depende de o registro ainda existir.
    const paths = (files ?? []).map((f) => f.storage_path);
    if (paths.length) await supabase.storage.from(MEMORY_BUCKET).remove(paths);
    const { data: gone, error } = await supabase
      .from("memory_records")
      .delete()
      .eq("id", data.id)
      .select("id");
    if (error) throw new Error(error.message);
    if (!gone.length) throw new Error("Apenas o autor ou um administrador pode excluir este registro.");
    return { ok: true };
  });

export const addMemoryAttachment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        recordId: z.string().uuid(),
        stepId: z.string().max(64).nullable(),
        name: z.string().min(1).max(300),
        mime: z.string().max(200),
        sizeKB: z.number().int().nonnegative(),
        storagePath: z.string().min(1).max(600),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("memory_attachments").insert({
      record_id: data.recordId,
      step_id: data.stepId,
      name: data.name,
      mime: data.mime,
      size_kb: data.sizeKB,
      storage_path: data.storagePath,
      uploaded_by: context.userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeMemoryAttachment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: file } = await supabase
      .from("memory_attachments")
      .select("storage_path")
      .eq("id", data.id)
      .maybeSingle();
    if (!file) return { ok: true };
    await supabase.storage.from(MEMORY_BUCKET).remove([file.storage_path]);
    const { error } = await supabase.from("memory_attachments").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
