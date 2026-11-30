-- Required property 3: a logged-out user and a logged-in non-member see nothing
-- (and can change nothing).
begin;
\ir fixtures.psql
select plan(13);

-- Logged out: the anon role has no privileges on any table at all.
:as_anon

select throws_ok($$ select * from public.profiles $$, '42501', null, 'anon cannot read profiles');
select throws_ok($$ select * from public.items $$,    '42501', null, 'anon cannot read items');
select throws_ok($$ select * from public.claims $$,   '42501', null, 'anon cannot read claims');
select throws_ok(
  $$ insert into public.items (title) values ('from anon') $$,
  '42501', null,
  'anon cannot add items'
);

-- Logged in, but not on the family list (auth user without a profile).
:as_dave

select is_empty($$ select * from public.profiles $$, 'non-member sees no profiles');
select is_empty($$ select * from public.items $$,    'non-member sees no items');
select is_empty($$ select * from public.claims $$,   'non-member sees no claims');

select throws_ok(
  $$ insert into public.items (title) values ('sneaky') $$,
  '42501', null,
  'non-member cannot add items'
);

select throws_ok(
  $$ insert into public.claims (item_id) values ('b0000000-0000-4000-8000-00000000000b') $$,
  '42501', null,
  'non-member cannot claim items'
);

delete from public.items where id = 'a0000000-0000-4000-8000-00000000000b';
delete from public.claims where item_id = 'a0000000-0000-4000-8000-00000000000a';
update public.profiles set display_name = 'Dave was here' where id = '11111111-1111-4111-8111-111111111111';

:as_superuser
select ok(
  exists (select 1 from public.items where id = 'a0000000-0000-4000-8000-00000000000b'),
  'non-member cannot delete items'
);
select ok(
  exists (select 1 from public.claims where item_id = 'a0000000-0000-4000-8000-00000000000a'),
  'non-member cannot delete claims'
);
select is(
  (select display_name from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  'Alice',
  'non-member cannot edit profiles'
);

-- The helper functions are not reachable for anon at all.
select ok(
  not has_schema_privilege('anon', 'private', 'usage'),
  'anon has no access to the private helper schema'
);

select * from finish();
rollback;
