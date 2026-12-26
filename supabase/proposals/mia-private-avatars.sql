-- Proposed migration; apply only after staging review.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('mia-avatars','mia-avatars',false,2097152,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy "MIA avatar read own" on storage.objects for select to authenticated
using (bucket_id = 'mia-avatars' and name = (select auth.uid())::text || '/avatar.webp');
create policy "MIA avatar insert own" on storage.objects for insert to authenticated
with check (bucket_id = 'mia-avatars' and name = (select auth.uid())::text || '/avatar.webp');
create policy "MIA avatar update own" on storage.objects for update to authenticated
using (bucket_id = 'mia-avatars' and name = (select auth.uid())::text || '/avatar.webp')
with check (bucket_id = 'mia-avatars' and name = (select auth.uid())::text || '/avatar.webp');
create policy "MIA avatar delete own" on storage.objects for delete to authenticated
using (bucket_id = 'mia-avatars' and name = (select auth.uid())::text || '/avatar.webp');
