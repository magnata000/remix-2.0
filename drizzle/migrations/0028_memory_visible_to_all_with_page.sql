ALTER POLICY "memory_records_select" ON public.memory_records USING (public.has_memory_access());

CREATE OR REPLACE FUNCTION public.can_view_memory(_record text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_memory_access() AND EXISTS (SELECT 1 FROM public.memory_records r WHERE r.id::text = _record)
$$;

COMMENT ON COLUMN public.memory_records.audience IS 'DEPRECATED: records are not addressed to people; everyone with the page sees them';
COMMENT ON COLUMN public.memory_records.recipient_ids IS 'DEPRECATED: records are not addressed to people; everyone with the page sees them';