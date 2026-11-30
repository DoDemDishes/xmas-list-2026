-- Required property 2: users cannot edit or delete other people's items.
-- (Admins may delete any item.)
begin;
\ir fixtures.psql
select plan(12);

:as_bob

-- Editing Alice's item affects nothing.
update public.items set title = 'hacked' where id = 'a0000000-0000-4000-8000-00000000000a';
:as_superuser
select is(
  (select title from public.items where id = 'a0000000-0000-4000-8000-00000000000a'),
  'Warm socks',
  'a member cannot edit someone else''s item'
);

-- Deleting Alice's item affects nothing (Bob is not an admin).
:as_bob
delete from public.items where id = 'a0000000-0000-4000-8000-00000000000a';
:as_superuser
select ok(
  exists (select 1 from public.items where id = 'a0000000-0000-4000-8000-00000000000a'),
  'a non-admin member cannot delete someone else''s item'
);

:as_bob
select throws_ok(
  $$ update public.items set owner_id = '11111111-1111-4111-8111-111111111111'
     where id = 'b0000000-0000-4000-8000-00000000000b' $$,
  '42501', null,
  'a member cannot hand their item to someone else (owner_id is not updatable)'
);

select throws_ok(
  $$ insert into public.items (owner_id, title) values ('11111111-1111-4111-8111-111111111111', 'planted') $$,
  '42501', null,
  'a member cannot add an item to someone else''s list'
);

select lives_ok(
  $$ insert into public.items (title, url, notes, price)
     values ('Slippers', 'https://example.com/slippers', 'size 44', '€20') $$,
  'a member can add an item to their own list'
);

select lives_ok(
  $$ insert into public.items (title) values ('Mystery gift') $$,
  'a member can add an item with just a title'
);

select is(
  (select owner_id from public.items where title = 'Mystery gift'),
  '22222222-2222-4222-8222-222222222222'::uuid,
  'new items are owned by the caller (owner_id defaults to auth.uid())'
);

update public.items set title = 'Noise-cancelling headphones' where id = 'b0000000-0000-4000-8000-00000000000b';
select is(
  (select title from public.items where id = 'b0000000-0000-4000-8000-00000000000b'),
  'Noise-cancelling headphones',
  'a member can edit their own item'
);

select throws_ok(
  $$ insert into public.items (title, url) values ('Bad link', 'javascript:alert(1)') $$,
  '23514', null,
  'only http(s) links are accepted'
);

delete from public.items where id = 'b0000000-0000-4000-8000-00000000000b';
:as_superuser
select ok(
  not exists (select 1 from public.items where id = 'b0000000-0000-4000-8000-00000000000b'),
  'a member can delete their own item'
);

-- Carol is an admin.
:as_carol
delete from public.items where id = 'a0000000-0000-4000-8000-00000000000b';
:as_superuser
select ok(
  not exists (select 1 from public.items where id = 'a0000000-0000-4000-8000-00000000000b'),
  'an admin can delete anyone''s item'
);

:as_carol
update public.items set title = 'admin edit' where id = 'a0000000-0000-4000-8000-00000000000a';
:as_superuser
select is(
  (select title from public.items where id = 'a0000000-0000-4000-8000-00000000000a'),
  'Warm socks',
  'an admin still cannot edit someone else''s item'
);

select * from finish();
rollback;
