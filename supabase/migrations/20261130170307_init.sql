-- Family Wishlist: schema and access rules.
--
-- The rule everything here protects: the owner of a list must NEVER be able to see
-- which of their items are claimed. Claims live in their own table so row-level
-- security can hide them from the item's owner.
--
-- Access model:
--   * Nothing is readable or writable unless logged in AND a member (has a profile).
--   * Table privileges are narrowed to what the policies need (belt and braces):
--     anon gets nothing at all; authenticated gets only specific columns.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 50),
  is_admin     boolean not null default false,
  created_at   timestamptz not null default now()
);

comment on table public.profiles is
  'One row per family member. Created by a trigger on auth.users; a profile row = membership.';

create table public.items (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 200),
  url        text check (url is null or (char_length(url) <= 2000 and url ~* '^https?://\S+$')),
  notes      text check (notes is null or char_length(notes) <= 2000),
  price      text check (price is null or char_length(price) <= 50),
  created_at timestamptz not null default now()
);

create index items_owner_id_idx on public.items (owner_id);

create table public.claims (
  -- Primary key on item_id: at most one claim per item.
  item_id    uuid primary key references public.items (id) on delete cascade,
  claimed_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index claims_claimed_by_idx on public.claims (claimed_by);

comment on table public.claims is
  'Who is buying which item. Hidden from the item''s owner by row-level security.';

-- ---------------------------------------------------------------------------
-- Helper functions
-- They live in a "private" schema that the Data API does not expose, so they
-- cannot be called as RPCs. SECURITY DEFINER lets policies use them without
-- recursing through the same policies; search_path is pinned to ''.
-- ---------------------------------------------------------------------------

create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create function private.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()));
$$;

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select is_admin from public.profiles where id = (select auth.uid())),
    false
  );
$$;

create function private.owns_item(p_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.items
    where id = p_item_id and owner_id = (select auth.uid())
  );
$$;

revoke all on function private.is_member(), private.is_admin(), private.owns_item(uuid) from public;
grant execute on function private.is_member(), private.is_admin(), private.owns_item(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Profile per new auth user (display_name from user_metadata.display_name,
-- falling back to the local part of the email address).
-- ---------------------------------------------------------------------------

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(
      coalesce(
        nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
        nullif(split_part(new.email, '@', 1), ''),
        'Family member'
      ),
      50
    )
  );
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Table privileges. Supabase grants ALL to anon and authenticated by default;
-- take that away and give back only what the app needs.
-- service_role (local admin scripts only) keeps full access.
-- ---------------------------------------------------------------------------

revoke all on public.profiles, public.items, public.claims from anon, authenticated;

-- profiles: read everyone; change only your own display_name (never is_admin).
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

-- items: owner_id comes from the column default (auth.uid()), never from the client.
grant select, delete on public.items to authenticated;
grant insert (title, url, notes, price) on public.items to authenticated;
grant update (title, url, notes, price) on public.items to authenticated;

-- claims: claimed_by comes from the column default (auth.uid()); claims are never updated.
grant select, delete on public.claims to authenticated;
grant insert (item_id) on public.claims to authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.items    enable row level security;
alter table public.claims   enable row level security;

-- profiles
create policy "Members can read all profiles"
  on public.profiles for select to authenticated
  using ((select private.is_member()));

create policy "Members can update their own profile"
  on public.profiles for update to authenticated
  using ((select private.is_member()) and id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- items
create policy "Members can read all items"
  on public.items for select to authenticated
  using ((select private.is_member()));

create policy "Members can add items to their own list"
  on public.items for insert to authenticated
  with check ((select private.is_member()) and owner_id = (select auth.uid()));

create policy "Members can edit their own items"
  on public.items for update to authenticated
  using ((select private.is_member()) and owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "Members can delete their own items; admins can delete any"
  on public.items for delete to authenticated
  using (
    (select private.is_member())
    and (owner_id = (select auth.uid()) or (select private.is_admin()))
  );

-- claims: the owner of an item can never see, create or remove claims on it.
create policy "Members can see claims on items they do not own"
  on public.claims for select to authenticated
  using ((select private.is_member()) and not private.owns_item(item_id));

create policy "Members can claim items they do not own"
  on public.claims for insert to authenticated
  with check (
    (select private.is_member())
    and claimed_by = (select auth.uid())
    and not private.owns_item(item_id)
  );

create policy "Members can remove their own claims"
  on public.claims for delete to authenticated
  using ((select private.is_member()) and claimed_by = (select auth.uid()));
