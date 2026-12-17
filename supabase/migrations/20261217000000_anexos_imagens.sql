begin;

alter table public.task_attachments drop constraint if exists task_attachments_tipo_check;
alter table public.task_attachments add constraint task_attachments_tipo_check
  check (tipo in ('pdf', 'csv', 'jpg', 'png', 'webp', 'gif'));

update storage.buckets
set allowed_mime_types = array(
  select distinct mime
  from unnest(coalesce(allowed_mime_types, array['application/pdf', 'text/csv']) ||
    array['image/jpeg', 'image/png', 'image/webp', 'image/gif']) as extensions(mime)
)
where id = 'anexos';

commit;
