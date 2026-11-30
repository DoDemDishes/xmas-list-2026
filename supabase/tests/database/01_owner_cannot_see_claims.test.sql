-- Required property 1: an owner cannot see claims on their own items.
begin;
\ir fixtures.psql
select plan(11);

-- Alice owns alice_socks (claimed by Bob) and alice_book (unclaimed).
:as_alice

select is_empty(
  $$ select * from public.claims
     where item_id in ('a0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-00000000000b') $$,
  'owner sees no claims on their own items'
);

select results_eq(
  $$ select item_id from public.claims order by item_id $$,
  $$ values ('b0000000-0000-4000-8000-00000000000a'::uuid) $$,
  'owner still sees claims on other people''s items'
);

select is(
  (select count(*)::int from public.claims),
  1,
  'count(*) on claims does not reveal claims on the owner''s items'
);

-- What an embedded PostgREST select (items?select=*,claims(*)) boils down to.
select is_empty(
  $$ select i.id from public.items i
     join public.claims c on c.item_id = i.id
     where i.owner_id = '11111111-1111-4111-8111-111111111111' $$,
  'joining items to claims reveals nothing for the owner''s items'
);

-- Claiming your own item is refused with the SAME error whether or not it is already
-- claimed, so the error can't be used to find out.
select throws_ok(
  $$ insert into public.claims (item_id) values ('a0000000-0000-4000-8000-00000000000b') $$,
  '42501', null,
  'owner cannot claim their own unclaimed item'
);

select throws_ok(
  $$ insert into public.claims (item_id) values ('a0000000-0000-4000-8000-00000000000a') $$,
  '42501', null,
  'owner gets the same error for their own already-claimed item (no leak via unique violation)'
);

-- Deleting claims on your own items silently affects nothing.
delete from public.claims where item_id = 'a0000000-0000-4000-8000-00000000000a';

:as_superuser
select is(
  (select claimed_by from public.claims where item_id = 'a0000000-0000-4000-8000-00000000000a'),
  '22222222-2222-4222-8222-222222222222'::uuid,
  'owner cannot remove someone else''s claim on their item'
);

-- Everyone else can see the claim.
:as_bob
select results_eq(
  $$ select claimed_by from public.claims where item_id = 'a0000000-0000-4000-8000-00000000000a' $$,
  $$ values ('22222222-2222-4222-8222-222222222222'::uuid) $$,
  'the claimer sees their own claim'
);

:as_carol
select results_eq(
  $$ select claimed_by from public.claims where item_id = 'a0000000-0000-4000-8000-00000000000a' $$,
  $$ values ('22222222-2222-4222-8222-222222222222'::uuid) $$,
  'a third member sees who claimed the item'
);

-- Same rule for Bob as an owner: Carol claimed bob_game, Bob must not see it.
:as_bob
select is_empty(
  $$ select * from public.claims
     where item_id in ('b0000000-0000-4000-8000-00000000000a', 'b0000000-0000-4000-8000-00000000000b') $$,
  'a different owner also sees no claims on their own items'
);

select is(
  (select count(*)::int from public.items i
   where i.owner_id = '22222222-2222-4222-8222-222222222222'
     and exists (select 1 from public.claims c where c.item_id = i.id)),
  0,
  'an EXISTS check on claims is just as blind for the owner'
);

select * from finish();
rollback;
