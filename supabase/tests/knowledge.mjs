import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const a = "11111111-1111-4111-8111-111111111111",
	b = "22222222-2222-4222-8222-222222222222";
const run = (s) => db.exec(s);
const rows = async (s) => (await db.query(s)).rows;
await run(
	`create role anon; create role authenticated;create schema auth; create table auth.users(id uuid primary key); insert into auth.users values ('${a}'),('${b}'); create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;grant usage on schema auth to authenticated;`,
);
await run(
	readFileSync(
		"supabase/migrations/20261225050000_mia_knowledge_memory.sql",
		"utf8",
	),
);
await run(
	`insert into mia_admins values ('${a}');set role authenticated;set test.uid='${a}';insert into mia_memory(note) values('private'); insert into mia_revisions(title,topic,source,body,lang) values ('A','B','C','orchid','vi')`,
);
const [draft] = await rows("select * from mia_revisions");
const search = () => rows("select * from mia_search('orchid')");
assert.equal((await search()).length, 0);
const publish = `insert into mia_publications(document_id,revision_id) values ('${draft.document_id}','${draft.id}')`;
await run(`set test.uid='${b}'`);
for (const table of [
	"mia_admins",
	"mia_memory",
	"mia_revisions",
	"mia_publications",
])
	assert.equal((await rows("select * from " + table)).length, 0);
await assert.rejects(run(publish));
await assert.rejects(run(`insert into mia_admins values ('${b}')`));
await run("delete from mia_memory");
await run(`set test.uid='${a}';${publish}`);
assert.equal((await rows("select * from mia_memory")).length, 1);
await run("set role anon");
assert.equal((await search()).length, 1);
await assert.rejects(rows("select * from mia_revisions"));
await run(
	`set role authenticated; insert into mia_publications(document_id) values ('${draft.document_id}')`,
);
assert.equal((await search()).length, 0);
await run(publish);
assert.equal((await search()).length, 1);
await db.close();
console.log("RLS, draft isolation, publication, withdrawal and restore passed");
