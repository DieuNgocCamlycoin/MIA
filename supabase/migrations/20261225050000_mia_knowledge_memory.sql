-- Apply after approval. Admin membership must be provisioned by the database owner.
create table public.mia_admins(user_id uuid primary key references auth.users on delete cascade);
create table public.mia_memory(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 note text not null check(length(trim(note)) between 1 and 600), created_at timestamptz not null default now()
);
create index mia_owner on public.mia_memory(owner_id);
create table public.mia_revisions(
 id uuid primary key default gen_random_uuid(), document_id uuid not null default gen_random_uuid(),
 revision bigint generated always as identity unique,
 title text not null check(length(trim(title)) between 1 and 160), topic text not null check(length(trim(topic)) between 1 and 100),
 source text not null check(length(trim(source)) between 1 and 600),
 body text not null check(length(trim(body)) between 1 and 200000),
 lang text not null check(lang in ('vi','en')), author uuid not null default auth.uid(),created_at timestamptz not null default now(),
 unique(document_id,id)
);
create index mia_text on public.mia_revisions using gin(to_tsvector('simple',title||' '||topic||' '||body));
create table public.mia_publications(
 event bigint generated always as identity primary key, document_id uuid not null, revision_id uuid,
 approved_by uuid not null default auth.uid(), created_at timestamptz not null default now(),
 foreign key(document_id,revision_id) references public.mia_revisions(document_id,id)
);
create index mia_latest on public.mia_publications(document_id,event desc);
alter table public.mia_admins enable row level security;
alter table public.mia_memory enable row level security;
alter table public.mia_revisions enable row level security;
alter table public.mia_publications enable row level security;
revoke all on public.mia_admins,public.mia_memory,public.mia_revisions,public.mia_publications from public,anon,authenticated;
grant select on public.mia_admins,public.mia_revisions,public.mia_publications to authenticated;
grant insert(document_id,title,topic,source,body,lang) on public.mia_revisions to authenticated;
grant insert(document_id,revision_id) on public.mia_publications to authenticated;
grant select,delete,insert(note),update(note) on public.mia_memory to authenticated;
create policy membership on public.mia_admins for select to authenticated using(user_id=(select auth.uid()));
create policy personal on public.mia_memory for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy editorial on public.mia_revisions for all to authenticated using(exists(select from public.mia_admins where user_id=(select auth.uid()))) with check(author=(select auth.uid()) and exists(select from public.mia_admins where user_id=(select auth.uid())));
create policy approval on public.mia_publications for all to authenticated using(exists(select from public.mia_admins where user_id=(select auth.uid()))) with check(approved_by=(select auth.uid()) and exists(select from public.mia_admins where user_id=(select auth.uid())));
-- The only public projection is the latest explicitly approved revision per document.
create function public.mia_search(q text, item uuid default null)
returns table(id uuid,title text,topic text,lang text,source text,revision bigint,body text)
language sql stable security definer set search_path='' as $$
 with current_publications as (
 select distinct on (p.document_id) p.document_id,p.revision_id from public.mia_publications p order by p.document_id,p.event desc
 ), terms as (select plainto_tsquery('simple',left(q,160)) as query)
 select r.id,r.title,r.topic,r.lang,r.source,r.revision,
 case when item is null then ts_headline('simple',r.body,t.query,'MaxWords=65, MinWords=15, StartSel=«, StopSel=»') else r.body end
 from current_publications p join public.mia_revisions r on r.id=p.revision_id cross join terms t
 where r.id=item or (item is null and to_tsvector('simple',r.title||' '||r.topic||' '||r.body) @@ t.query)
 order by r.revision desc limit 3
$$;
revoke all on function public.mia_search(text,uuid) from public;
grant execute on function public.mia_search(text,uuid) to anon,authenticated;
