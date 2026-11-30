-- Required property 4: users cannot set is_admin on themselves.
-- Also: users can change only their own display_name, and cannot create or delete profiles.
begin;
\ir fixtures.psql
select plan(9);

:as_bob

select throws_ok(
  $$ update public.profiles set is_admin = true where id = '22222222-2222-4222-8222-222222222222' $$,
  '42501', null,
  'a member cannot make themselves admin'
);

select throws_ok(
  $$ update public.profiles set is_admin = true, display_name = 'Bob' where id = '22222222-2222-4222-8222-222222222222' $$,
  '42501', null,
  'is_admin cannot be smuggled in alongside an allowed column'
);

select throws_ok(
  $$ update public.profiles set is_admin = false where id = '33333333-3333-4333-8333-333333333333' $$,
  '42501', null,
  'a member cannot change someone else''s admin flag'
);

select throws_ok(
  $$ insert into public.profiles (id, display_name, is_admin)
     values ('44444444-4444-4444-8444-444444444444', 'Dave', true) $$,
  '42501', null,
  'a member cannot create profiles (which would add members or admins)'
);

select throws_ok(
  $$ delete from public.profiles where id = '22222222-2222-4222-8222-222222222222' $$,
  '42501', null,
  'a member cannot delete profiles'
);

update public.profiles set display_name = 'Robert' where id = '22222222-2222-4222-8222-222222222222';
update public.profiles set display_name = 'Bob was here' where id = '11111111-1111-4111-8111-111111111111';

:as_superuser
select is(
  (select display_name from public.profiles where id = '22222222-2222-4222-8222-222222222222'),
  'Robert',
  'a member can change their own display name'
);
select is(
  (select display_name from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  'Alice',
  'a member cannot change someone else''s display name'
);
select is(
  (select is_admin from public.profiles where id = '22222222-2222-4222-8222-222222222222'),
  false,
  'bob is still not an admin'
);

-- Even an admin cannot flip is_admin from the browser; only the service role can.
:as_carol
select throws_ok(
  $$ update public.profiles set is_admin = true where id = '22222222-2222-4222-8222-222222222222' $$,
  '42501', null,
  'an admin cannot promote others from the browser either'
);

select * from finish();
rollback;
