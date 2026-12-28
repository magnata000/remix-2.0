ALTER TYPE public.page_key ADD VALUE IF NOT EXISTS 'memoria';

CREATE TABLE public.memory_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('passo_a_passo','manual','processo','nota')),
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  summary text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Geral' CHECK (length(btrim(category)) > 0),
  tags text[] NOT NULL DEFAULT '{}',
  content jsonb NOT NULL DEFAULT '{}'::jsonb,
  linked_ids uuid[] NOT NULL DEFAULT '{}',
  audience text NOT NULL DEFAULT 'todos' CHECK (audience IN ('todos','especificos')),
  recipient_ids uuid[] NOT NULL DEFAULT '{}',
  created_by uuid NOT NULL DEFAULT auth.uid(),
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX memory_records_created_by_idx ON public.memory_records (created_by);
CREATE INDEX memory_records_recipients_idx ON public.memory_records USING gin (recipient_ids);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.memory_records TO authenticated;
GRANT ALL ON public.memory_records TO service_role;
ALTER TABLE public.memory_records ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.memory_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  record_id uuid NOT NULL REFERENCES public.memory_records(id) ON DELETE CASCADE,
  step_id text,
  name text NOT NULL,
  mime text NOT NULL DEFAULT 'application/octet-stream',
  size_kb integer NOT NULL DEFAULT 0,
  storage_path text NOT NULL UNIQUE,
  uploaded_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT memory_attachments_path_in_record CHECK (storage_path LIKE record_id::text || '/%')
);
CREATE INDEX memory_attachments_record_id_idx ON public.memory_attachments (record_id);
GRANT SELECT, INSERT, DELETE ON public.memory_attachments TO authenticated;
GRANT ALL ON public.memory_attachments TO service_role;
ALTER TABLE public.memory_attachments ENABLE ROW LEVEL SECURITY;

-- Page access compared as text: the new enum value cannot be used as an enum literal in the transaction that adds it.
CREATE OR REPLACE FUNCTION public.has_memory_access()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_team_member(auth.uid()) AND EXISTS (
    SELECT 1 FROM public.user_permissions
    WHERE user_id = auth.uid() AND page_key::text = 'memoria' AND can_access)
$$;

CREATE OR REPLACE FUNCTION public.can_view_memory(_record text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_memory_access() AND EXISTS (
    SELECT 1 FROM public.memory_records r
    WHERE r.id::text = _record AND (
      r.audience = 'todos' OR r.created_by = auth.uid() OR auth.uid() = ANY (r.recipient_ids)
      OR public.has_role(auth.uid(), 'admin')))
$$;

CREATE OR REPLACE FUNCTION public.can_edit_memory(_record text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_memory_access() AND EXISTS (
    SELECT 1 FROM public.memory_records r
    WHERE r.id::text = _record AND (r.created_by = auth.uid() OR public.has_role(auth.uid(), 'admin')))
$$;

REVOKE EXECUTE ON FUNCTION public.has_memory_access() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_view_memory(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_edit_memory(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_memory_access() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_view_memory(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_edit_memory(text) TO authenticated, service_role;

CREATE POLICY "memory_records_select" ON public.memory_records FOR SELECT TO authenticated
USING (public.has_memory_access() AND (
  audience = 'todos' OR created_by = auth.uid() OR auth.uid() = ANY (recipient_ids)
  OR public.has_role(auth.uid(), 'admin')));
CREATE POLICY "memory_records_insert" ON public.memory_records FOR INSERT TO authenticated
WITH CHECK (public.has_memory_access() AND created_by = auth.uid());
CREATE POLICY "memory_records_update" ON public.memory_records FOR UPDATE TO authenticated
USING (public.has_memory_access() AND (created_by = auth.uid() OR public.has_role(auth.uid(), 'admin')))
WITH CHECK (public.has_memory_access() AND (created_by = auth.uid() OR public.has_role(auth.uid(), 'admin')));
CREATE POLICY "memory_records_delete" ON public.memory_records FOR DELETE TO authenticated
USING (public.has_memory_access() AND (created_by = auth.uid() OR public.has_role(auth.uid(), 'admin')));

CREATE POLICY "memory_attachments_select" ON public.memory_attachments FOR SELECT TO authenticated
USING (public.can_view_memory(record_id::text));
CREATE POLICY "memory_attachments_insert" ON public.memory_attachments FOR INSERT TO authenticated
WITH CHECK (public.can_edit_memory(record_id::text) AND uploaded_by = auth.uid());
CREATE POLICY "memory_attachments_delete" ON public.memory_attachments FOR DELETE TO authenticated
USING (public.can_edit_memory(record_id::text));

CREATE POLICY "memory_files_select" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'memory-attachments' AND public.can_view_memory(split_part(name, '/', 1)));
CREATE POLICY "memory_files_insert" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'memory-attachments' AND public.can_edit_memory(split_part(name, '/', 1)));
CREATE POLICY "memory_files_delete" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'memory-attachments' AND public.can_edit_memory(split_part(name, '/', 1)));

CREATE OR REPLACE FUNCTION public.memory_records_touch()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  NEW.updated_by = auth.uid();
  NEW.created_at = OLD.created_at;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_memory_records_touch BEFORE UPDATE ON public.memory_records
FOR EACH ROW EXECUTE FUNCTION public.memory_records_touch();

CREATE OR REPLACE FUNCTION public.delete_team_member(_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _me uuid := auth.uid();
BEGIN
  IF _me IS NULL OR NOT public.has_role(_me, 'admin') THEN RAISE EXCEPTION 'Apenas administradores podem excluir usuários.'; END IF;
  IF _user_id = _me THEN RAISE EXCEPTION 'Você não pode excluir o próprio usuário.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM team_members WHERE id = _user_id) THEN RAISE EXCEPTION 'Usuário não encontrado.'; END IF;
  IF public.has_role(_user_id, 'admin') AND (
    SELECT count(*) FROM user_roles r JOIN team_members m ON m.id = r.user_id
    WHERE r.role = 'admin' AND m.status = 'ativo' AND r.user_id <> _user_id) = 0 THEN
    RAISE EXCEPTION 'Não é possível excluir o último administrador.';
  END IF;
  UPDATE clients SET assignee_id = _me WHERE assignee_id = _user_id;
  UPDATE policies SET assignee_id = _me WHERE assignee_id = _user_id;
  UPDATE opportunities SET assignee_id = _me WHERE assignee_id = _user_id;
  UPDATE tasks SET assignee_id = _me WHERE assignee_id = _user_id;
  UPDATE scheduled_tasks SET assignee_id = _me WHERE assignee_id = _user_id;
  UPDATE commission_payouts SET user_id = _me WHERE user_id = _user_id;
  UPDATE seller_payouts SET seller_id = _me WHERE seller_id = _user_id;
  UPDATE memory_records SET created_by = _me WHERE created_by = _user_id;
  UPDATE memory_records SET recipient_ids = array_remove(recipient_ids, _user_id) WHERE _user_id = ANY (recipient_ids);
  DELETE FROM access_requests WHERE user_id = _user_id;
  DELETE FROM user_roles WHERE user_id = _user_id;
  DELETE FROM team_members WHERE id = _user_id;
END $function$;