import { supabase, type Claim, type Item, type Me, type Profile } from '../supabase';
import { busy, h, loading, notify } from '../dom';
import { itemBody } from './my-list';

export type FamilyContext = { me: Me };

type Person = Pick<Profile, 'id' | 'display_name'>;
type FamilyItem = Omit<Item, 'created_at'>;
type ClaimRow = Pick<Claim, 'item_id' | 'claimed_by'>;

// Which people's sections are open; kept while you move around the app.
const openPeople = new Set<string>();

export function renderFamily(root: HTMLElement, ctx: FamilyContext): void {
  const { me } = ctx;
  const body = h('div', { class: 'family' }, loading());
  let people: Person[] = [];
  let items: FamilyItem[] = [];
  let claims = new Map<string, string>(); // item_id → claimed_by
  let names = new Map<string, string>(); // profile id → display name

  root.replaceChildren(
    h(
      'section',
      { class: 'card intro' },
      h('h2', null, "Everyone's lists"),
      h(
        'p',
        null,
        "Tap Claim when you're getting something, so nobody buys it twice. The person whose list it is can never see claims.",
      ),
    ),
    body,
  );

  async function load(focusItemId?: string): Promise<void> {
    // Three small queries. Row-level security does the filtering: claims on
    // your own items never come back, and your own items are excluded here.
    const [profilesRes, itemsRes, claimsRes] = await Promise.all([
      supabase.from('profiles').select('id, display_name'),
      supabase
        .from('items')
        .select('id, owner_id, title, url, notes, price')
        .neq('owner_id', me.id)
        .order('created_at', { ascending: true }),
      supabase.from('claims').select('item_id, claimed_by'),
    ]);
    const error = profilesRes.error ?? itemsRes.error ?? claimsRes.error;
    if (error) {
      console.error(error);
      body.replaceChildren(
        h(
          'div',
          { class: 'card' },
          h('p', null, "Couldn't load the family lists."),
          h('button', { type: 'button', class: 'btn secondary', on: { click: () => void load() } }, 'Try again'),
        ),
      );
      return;
    }
    const collator = new Intl.Collator(undefined, { sensitivity: 'base' });
    names = new Map((profilesRes.data ?? []).map((p) => [p.id, p.display_name]));
    people = (profilesRes.data ?? [])
      .filter((p) => p.id !== me.id)
      .sort((a, b) => collator.compare(a.display_name, b.display_name));
    items = itemsRes.data ?? [];
    claims = new Map((claimsRes.data ?? []).map((c: ClaimRow) => [c.item_id, c.claimed_by]));
    draw();
    if (focusItemId) {
      body
        .querySelector<HTMLElement>(`[data-item="${CSS.escape(focusItemId)}"] .claim-row button`)
        ?.focus({ preventScroll: true });
    }
  }

  function draw(): void {
    if (people.length === 0) {
      body.replaceChildren(h('p', { class: 'empty' }, "Nobody else is on the family list yet."));
      return;
    }
    const mine = items.filter((item) => claims.get(item.id) === me.id);
    body.replaceChildren(
      ...(mine.length ? [shoppingList(mine)] : []),
      ...people.map(personSection),
    );
  }

  function shoppingList(mine: FamilyItem[]): HTMLElement {
    return h(
      'section',
      { class: 'card shopping' },
      h('h3', null, "You're getting"),
      h(
        'ul',
        null,
        ...mine.map((item) =>
          h('li', null, h('strong', null, item.title), ` for ${names.get(item.owner_id) ?? 'someone'}`),
        ),
      ),
    );
  }

  function personSection(person: Person): HTMLElement {
    const theirs = items.filter((item) => item.owner_id === person.id);
    const free = theirs.filter((item) => !claims.has(item.id)).length;
    const summaryText =
      theirs.length === 0
        ? 'nothing yet'
        : `${theirs.length} ${theirs.length === 1 ? 'idea' : 'ideas'} · ${free} still free`;

    const details = h(
      'details',
      { class: 'person', open: openPeople.has(person.id) },
      h(
        'summary',
        null,
        h('span', { class: 'person-name' }, person.display_name),
        h('span', { class: 'person-count' }, summaryText),
      ),
      theirs.length
        ? h('div', { class: 'items' }, ...theirs.map((item) => familyItemCard(item, person)))
        : h('p', { class: 'empty' }, `${person.display_name} hasn't added anything yet.`),
    );
    details.addEventListener('toggle', () => {
      if (details.open) openPeople.add(person.id);
      else openPeople.delete(person.id);
    });
    return details;
  }

  function familyItemCard(item: FamilyItem, owner: Person): HTMLElement {
    const claimedBy = claims.get(item.id);
    const claimRow = h('div', { class: 'claim-row' });

    if (!claimedBy) {
      const claim = h('button', { type: 'button', class: 'btn primary small' }, 'Claim');
      claim.addEventListener('click', () => {
        void busy(claim, async () => {
          const { error } = await supabase.from('claims').insert({ item_id: item.id });
          if (error) {
            if (error.code === '23505') notify('Someone just claimed this one.', 'error');
            else if (error.code === '23503') notify('That idea was just removed from the list.', 'error');
            else {
              console.error(error);
              notify("Couldn't claim that. Please try again.", 'error');
            }
          } else {
            notify(`Claimed. ${owner.display_name} won't see it.`);
          }
          await load(item.id);
        });
      });
      claimRow.append(claim);
    } else if (claimedBy === me.id) {
      const unclaim = h('button', { type: 'button', class: 'btn secondary small' }, 'Un-claim');
      unclaim.addEventListener('click', () => {
        void busy(unclaim, async () => {
          const { error } = await supabase
            .from('claims')
            .delete()
            .eq('item_id', item.id)
            .eq('claimed_by', me.id);
          if (error) {
            console.error(error);
            notify("Couldn't un-claim that. Please try again.", 'error');
          } else {
            notify('Un-claimed. Someone else can get it now.');
          }
          await load(item.id);
        });
      });
      claimRow.append(h('span', { class: 'badge mine' }, 'Claimed by you'), unclaim);
    } else {
      claimRow.append(h('span', { class: 'badge' }, `Claimed by ${names.get(claimedBy) ?? 'someone'}`));
    }

    if (me.is_admin) claimRow.append(adminDelete(item, owner));

    const card = h(
      'article',
      {
        class: `card item${claimedBy && claimedBy !== me.id ? ' is-claimed' : ''}${claimedBy === me.id ? ' is-mine' : ''}`,
        'data-item': item.id,
      },
      ...itemBody(item),
      claimRow,
    );
    return card;
  }

  function adminDelete(item: FamilyItem, owner: Person): HTMLElement {
    const slot = h('span', { class: 'admin-slot' });
    const open = h('button', { type: 'button', class: 'btn quiet small' }, 'Delete (admin)');
    open.addEventListener('click', () => {
      const yes = h('button', { type: 'button', class: 'btn danger small' }, 'Delete');
      const no = h('button', { type: 'button', class: 'btn secondary small' }, 'Cancel');
      yes.addEventListener('click', () => {
        void busy(yes, async () => {
          const { error } = await supabase.from('items').delete().eq('id', item.id);
          if (error) {
            console.error(error);
            notify("Couldn't delete that. Please try again.", 'error');
          } else {
            notify('Deleted.');
          }
          await load();
        });
      });
      no.addEventListener('click', () => {
        slot.replaceChildren(open);
        open.focus();
      });
      slot.replaceChildren(
        h('span', { class: 'confirm-text' }, `Delete from ${owner.display_name}'s list for everyone?`),
        yes,
        no,
      );
      no.focus();
    });
    slot.append(open);
    return slot;
  }

  void load();
}
