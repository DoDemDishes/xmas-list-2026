-- Extra guarantees: claim rules, RLS coverage, privileges, and the profile trigger.
begin;
\ir fixtures.psql
select plan(14);

-- ---- Claim rules -----------------------------------------------------------

:as_carol
select throws_ok(
  $$ insert into public.claims (item_id) values ('a0000000-0000-4000-8000-00000000000a') $$,
  '23505', null,
  'one claim per item: a second claim on the same item fails'
);

select throws_ok(
  $$ insert into public.claims (item_id, claimed_by)
     values ('a0000000-0000-4000-8000-00000000000b', '22222222-2222-4222-8222-222222222222') $$,
  '42501', null,
  'a member cannot claim on someone else''s behalf'
);

select lives_ok(
  $$ insert into public.claims (item_id) values ('a0000000-0000-4000-8000-00000000000b') $$,
  'a member can claim someone else''s unclaimed item'
);

select is(
  (select claimed_by from public.claims where item_id = 'a0000000-0000-4000-8000-00000000000b'),
  '33333333-3333-4333-8333-333333333333'::uuid,
  'claimed_by is the caller'
);

-- Carol tries to remove Bob's claim on alice_socks.
delete from public.claims where item_id = 'a0000000-0000-4000-8000-00000000000a';
:as_superuser
select ok(
  exists (select 1 from public.claims where item_id = 'a0000000-0000-4000-8000-00000000000a'),
  'a member cannot remove someone else''s claim'
);

:as_bob
delete from public.claims where item_id = 'a0000000-0000-4000-8000-00000000000a';
:as_superuser
select ok(
  not exists (select 1 from public.claims where item_id = 'a0000000-0000-4000-8000-00000000000a'),
  'a member can un-claim their own claim'
);

:as_bob
select throws_ok(
  $$ update public.claims set claimed_by = '22222222-2222-4222-8222-222222222222'
     where item_id = 'b0000000-0000-4000-8000-00000000000a' $$,
  '42501', null,
  'claims cannot be updated (no stealing a claim)'
);

-- ---- Structure ---------------------------------------------------------------

:as_superuser
select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'row-level security is enabled on every table in public'
);

select is_empty(
  $$ select table_name, privilege_type from information_schema.role_table_grants
     where grantee = 'anon' and table_schema = 'public' $$,
  'anon has no privileges on any public table'
);

select col_is_pk('public', 'claims', 'item_id', 'claims are keyed by item (one claim per item)');

select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' $$,
  'no functions are exposed as RPCs in public'
);

-- ---- Profile trigger ---------------------------------------------------------

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-0000-0000-000000000000', '55555555-5555-4555-8555-555555555555', 'authenticated', 'authenticated',
   'erin@test.local', '{"display_name":"  Auntie Erin  "}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '66666666-6666-4666-8666-666666666666', 'authenticated', 'authenticated',
   'frank.lastname@test.local', '{}', now(), now());

select results_eq(
  $$ select display_name, is_admin from public.profiles where id = '55555555-5555-4555-8555-555555555555' $$,
  $$ values ('Auntie Erin'::text, false) $$,
  'a new auth user gets a profile named from user_metadata.display_name, not admin'
);

select is(
  (select display_name from public.profiles where id = '66666666-6666-4666-8666-666666666666'),
  'frank.lastname',
  'without a display_name the profile falls back to the email''s local part'
);

delete from auth.users where id = '55555555-5555-4555-8555-555555555555';
select ok(
  not exists (select 1 from public.profiles where id = '55555555-5555-4555-8555-555555555555'),
  'deleting the auth user removes the profile (membership)'
);

select * from finish();
rollback;
