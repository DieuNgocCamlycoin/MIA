begin;
insert into auth.users(id) values ('d93c6bbe-b08b-4f97-a3c1-487710075178'),('48afbc90-b82b-4a52-8efb-b23c77604f93');
set local role authenticated;
set local request.jwt.claim.sub = 'd93c6bbe-b08b-4f97-a3c1-487710075178';
insert into public.profiles(id,display_name) values(auth.uid(),'A');
insert into public.profiles(id,display_name,preferred_language) values(auth.uid(),'A2','en') on conflict(id) do update set id=excluded.id, display_name=excluded.display_name,preferred_language=excluded.preferred_language;
do $$begin
if not exists(select from public.profiles where display_name='A2') then raise exception 'owner read failed'; end if;
begin
insert into public.profiles(id,display_name) values('48afbc90-b82b-4a52-8efb-b23c77604f93','bad');
raise exception 'wrong owner insert succeeded';
exception when insufficient_privilege then null;
end;
end$$;
set local request.jwt.claim.sub = '48afbc90-b82b-4a52-8efb-b23c77604f93';
do $$begin
if exists(select from public.profiles) then raise exception 'cross read'; end if;
update public.profiles set display_name='bad'; if found then raise exception 'cross update';end if;
delete from public.profiles; if found then raise exception 'cross delete';end if;
end$$;
select 'RLS passed' as result, has_table_privilege('anon','public.profiles','select') as anon_select;
rollback;
