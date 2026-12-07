-- Bucket público para fotos de restaurantes (subidas por el dueño).
insert into storage.buckets (id, name, public)
values ('restaurant-photos', 'restaurant-photos', true)
on conflict (id) do nothing;

-- Lectura pública.
drop policy if exists "restaurant photos public read" on storage.objects;
create policy "restaurant photos public read"
on storage.objects for select
using (bucket_id = 'restaurant-photos');

-- Subida: usuario autenticado, solo en su propia carpeta (primer segmento = uid).
drop policy if exists "restaurant photos owner insert" on storage.objects;
create policy "restaurant photos owner insert"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'restaurant-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- Borrado: solo sus propios archivos.
drop policy if exists "restaurant photos owner delete" on storage.objects;
create policy "restaurant photos owner delete"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'restaurant-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
);
