import { supabase, type Claim, type Item, type Me, type Profile } from '../supabase';
import { busy, h, loading, notify } from '../dom';
import { itemBody } from './my-list';
import { lang, t } from '../i18n';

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
      h('h2', null, t.familyTitle),
      h('p', null, t.familyIntro),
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
          h('p', null, t.familyLoadFailed),
          h('button', { type: 'button', class: 'btn secondary', on: { click: () => void load() } }, t.tryAgain),
        ),
      );
      return;
    }
    const collator = new Intl.Collator(lang, { sensitivity: 'base' });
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
      body.replaceChildren(h('p', { class: 'empty' }, t.nobodyElse));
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
      h('h3', null, t.yourClaimsTitle),
      h(
        'ul',
        null,
        ...mine.map((item) =>
          h('li', null, h('strong', null, item.title), t.forWhom(names.get(item.owner_id) ?? t.someone)),
        ),
      ),
    );
  }

  function personSection(person: Person): HTMLElement {
    const theirs = items.filter((item) => item.owner_id === person.id);
    const free = theirs.filter((item) => !claims.has(item.id)).length;
    const summaryText = theirs.length === 0 ? t.nothingYet : t.personSummary(theirs.length, free);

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
        : h('p', { class: 'empty' }, t.personEmpty(person.display_name)),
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
      const claim = h('button', { type: 'button', class: 'btn primary small' }, t.claim);
      claim.addEventListener('click', () => {
        void busy(claim, async () => {
          const { error } = await supabase.from('claims').insert({ item_id: item.id });
          if (error) {
            if (error.code === '23505') notify(t.claimTaken, 'error');
            else if (error.code === '23503') notify(t.claimGone, 'error');
            else {
              console.error(error);
              notify(t.claimFailed, 'error');
            }
          } else {
            notify(t.claimed(owner.display_name));
          }
          await load(item.id);
        });
      });
      claimRow.append(claim);
    } else if (claimedBy === me.id) {
      const unclaim = h('button', { type: 'button', class: 'btn secondary small' }, t.unclaim);
      unclaim.addEventListener('click', () => {
        void busy(unclaim, async () => {
          const { error } = await supabase
            .from('claims')
            .delete()
            .eq('item_id', item.id)
            .eq('claimed_by', me.id);
          if (error) {
            console.error(error);
            notify(t.unclaimFailed, 'error');
          } else {
            notify(t.unclaimed);
          }
          await load(item.id);
        });
      });
      claimRow.append(h('span', { class: 'badge mine' }, t.claimedByYou), unclaim);
    } else {
      claimRow.append(h('span', { class: 'badge' }, t.claimedBy(names.get(claimedBy) ?? t.someone)));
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
    const open = h('button', { type: 'button', class: 'btn quiet small' }, t.adminDelete);
    open.addEventListener('click', () => {
      const yes = h('button', { type: 'button', class: 'btn danger small' }, t.delete);
      const no = h('button', { type: 'button', class: 'btn secondary small' }, t.cancel);
      yes.addEventListener('click', () => {
        void busy(yes, async () => {
          const { error } = await supabase.from('items').delete().eq('id', item.id);
          if (error) {
            console.error(error);
            notify(t.deleteFailed, 'error');
          } else {
            notify(t.deleted);
          }
          await load();
        });
      });
      no.addEventListener('click', () => {
        slot.replaceChildren(open);
        open.focus();
      });
      slot.replaceChildren(
        h('span', { class: 'confirm-text' }, t.adminDeleteQuestion(owner.display_name)),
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
