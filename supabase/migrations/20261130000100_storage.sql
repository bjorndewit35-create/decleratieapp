-- Afgeschermde opslag voor bonnetjes.
-- Pad: <medewerker-id>/<declaratie-id>/<bestand>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

-- Uploaden alleen in de eigen map
create policy receipts_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

-- Bekijken: als je de bijbehorende declaratie mag zien (RLS op receipts/expenses)
create policy receipts_read on storage.objects for select to authenticated
  using (bucket_id = 'receipts'
         and exists (select 1 from public.receipts r where r.storage_path = name));

-- Verwijderen alleen zolang de declaratie een concept is
create policy receipts_remove on storage.objects for delete to authenticated
  using (bucket_id = 'receipts'
         and (storage.foldername(name))[1] = auth.uid()::text
         and exists (select 1 from public.receipts r
                     join public.expenses e on e.id = r.expense_id
                     where r.storage_path = name and e.status = 'concept'));
