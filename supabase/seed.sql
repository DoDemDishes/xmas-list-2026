-- Local development seed: SYNTHETIC people only (never real family data).
-- Applied by `npm run db:reset`. They all have the LOCAL family password "local test password"
-- (the same as FAMILY_PASSWORD in .env.example), so you can log in as any of them at localhost.
--
--   alice@example.com  "Alice"
--   bob@example.com    "Bob"
--   carol@example.com  "Carol" (admin)

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
   'alice@example.com', extensions.crypt('local test password', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Alice"}',
   now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
   'bob@example.com', extensions.crypt('local test password', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Bob"}',
   now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
   'carol@example.com', extensions.crypt('local test password', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Carol"}',
   now(), now(), '', '', '', '');

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select id::text, id,
       jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users
where email in ('alice@example.com', 'bob@example.com', 'carol@example.com');

-- Profiles were created by the on_auth_user_created trigger.
update public.profiles set is_admin = true where id = 'cccccccc-0000-4000-8000-000000000003';

insert into public.items (id, owner_id, title, url, notes, price) values
  ('a1000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
   'Warm wool socks', 'https://example.com/socks', 'Size 38-40, any colour except yellow', '€15'),
  ('a2000000-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001',
   'A cookbook', null, 'Something vegetarian', null),
  ('b1000000-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002',
   'Board game', 'https://example.com/board-game', null, '~€40'),
  ('b2000000-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-000000000002',
   'Wireless headphones', 'https://example.com/headphones', 'Over-ear please', '€80-120'),
  ('c1000000-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000003',
   'Knitted scarf', null, 'Long and cosy', null);

-- Bob is getting Alice's socks; Carol is getting Bob's board game.
insert into public.claims (item_id, claimed_by) values
  ('a1000000-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002'),
  ('b1000000-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000003');
