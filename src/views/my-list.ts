import { supabase, type Item, type Me } from '../supabase';
import { busy, extLink, field, h, hostOf, loading, notify } from '../dom';
import { itemForm, type ItemValues } from './item-form';
import { t } from '../i18n';

export type MyListContext = {
  me: Me;
  onNameChange: (name: string) => void;
};

// Only item columns are fetched here. Claims are never requested on this
// page, and the database wouldn't return claims on your own items anyway.
const ITEM_COLUMNS = 'id, owner_id, title, url, notes, price, created_at';

export function renderMyList(root: HTMLElement, ctx: MyListContext): void {
  const listEl = h('div', { class: 'items' }, loading());
  const addSlot = h('div', { class: 'add-slot' });
  let items: Item[] = [];
  let editingId: string | null = null;

  root.replaceChildren(
    h(
      'section',
      { class: 'card intro' },
      h('h2', null, t.myListTitle),
      h('p', null, t.myListIntro),
      nameRow(ctx),
    ),
    addSlot,
    listEl,
  );

  async function load(): Promise<void> {
    const { data, error } = await supabase
      .from('items')
      .select(ITEM_COLUMNS)
      .eq('owner_id', ctx.me.id)
      .order('created_at', { ascending: true });
    if (error) {
      console.error(error);
      listEl.replaceChildren(
        h(
          'div',
          { class: 'card' },
          h('p', null, t.myListLoadFailed),
          h('button', { type: 'button', class: 'btn secondary', on: { click: () => void load() } }, t.tryAgain),
        ),
      );
      return;
    }
    items = data;
    draw();
  }

  function draw(): void {
    renderAdd(items.length === 0);
    if (items.length === 0) {
      listEl.replaceChildren(h('p', { class: 'empty' }, t.myListEmpty));
      return;
    }
    listEl.replaceChildren(
      h('h3', { class: 'list-heading' }, t.ideas(items.length)),
      ...items.map((item) => (item.id === editingId ? editCard(item) : itemCard(item))),
    );
  }

  function renderAdd(open: boolean): void {
    if (!open) {
      const openButton = h(
        'button',
        {
          type: 'button',
          class: 'btn primary block',
          on: {
            click: () => {
              renderAdd(true);
              addSlot.querySelector('input')?.focus();
            },
          },
        },
        t.addIdeaButton,
      );
      addSlot.replaceChildren(openButton);
      return;
    }
    const form = itemForm({
      submitLabel: t.addToList,
      onSave: async (values) => {
        const { error } = await supabase.from('items').insert(values);
        if (error) return saveError(error);
        notify(t.added);
        await load();
        addSlot.querySelector('input')?.focus();
        return null;
      },
      onCancel: items.length > 0 ? () => renderAdd(false) : undefined,
    });
    addSlot.replaceChildren(h('section', { class: 'card' }, h('h3', null, t.addIdeaTitle), form));
  }

  function itemCard(item: Item): HTMLElement {
    const actions = h('div', { class: 'actions' });

    function showDefaultActions(): void {
      actions.replaceChildren(
        h(
          'button',
          {
            type: 'button',
            class: 'btn secondary small',
            on: {
              click: () => {
                editingId = item.id;
                draw();
                listEl.querySelector<HTMLInputElement>(`[data-item="${CSS.escape(item.id)}"] input`)?.focus();
              },
            },
          },
          t.edit,
        ),
        h('button', { type: 'button', class: 'btn quiet small', on: { click: showConfirm } }, t.delete),
      );
    }

    function showConfirm(): void {
      const yes = h('button', { type: 'button', class: 'btn danger small' }, t.yesDelete);
      const no = h('button', { type: 'button', class: 'btn secondary small' }, t.keepIt);
      yes.addEventListener('click', () => {
        void busy(yes, async () => {
          const { error } = await supabase.from('items').delete().eq('id', item.id);
          if (error) {
            console.error(error);
            notify(t.deleteFailed, 'error');
            return;
          }
          notify(t.deleted);
          await load();
        });
      });
      no.addEventListener('click', () => {
        showDefaultActions();
        actions.querySelector('button')?.focus();
      });
      actions.replaceChildren(h('span', { class: 'confirm-text' }, t.deleteIdeaQuestion), yes, no);
      no.focus();
    }

    showDefaultActions();
    return h('article', { class: 'card item', 'data-item': item.id }, ...itemBody(item), actions);
  }

  function editCard(item: Item): HTMLElement {
    const form = itemForm({
      initial: item,
      submitLabel: t.save,
      onSave: async (values: ItemValues) => {
        const { error } = await supabase.from('items').update(values).eq('id', item.id);
        if (error) return saveError(error);
        editingId = null;
        notify(t.saved);
        await load();
        return null;
      },
      onCancel: () => {
        editingId = null;
        draw();
      },
    });
    return h('article', { class: 'card item editing', 'data-item': item.id }, h('h3', null, t.editIdeaTitle), form);
  }

  void load();
}

/** Title, price, link and notes: shared with the family view. */
export function itemBody(item: Pick<Item, 'title' | 'url' | 'price' | 'notes'>): HTMLElement[] {
  const parts: HTMLElement[] = [h('h3', { class: 'item-title' }, item.title)];
  const price = item.price ? h('span', { class: 'price' }, item.price) : null;
  const link = extLink(item.url, `${hostOf(item.url ?? '') || t.openLink} ↗`, { class: 'item-link' });
  if (price || link) parts.push(h('p', { class: 'item-meta' }, price, link));
  if (item.notes) parts.push(h('p', { class: 'item-notes' }, item.notes));
  return parts;
}

function saveError(error: { code?: string; message: string }): string {
  console.error(error);
  if (error.code === '23514') return t.saveInvalid;
  return t.saveFailed;
}

function nameRow(ctx: MyListContext): HTMLElement {
  const row = h('div', { class: 'name-row' });

  function show(): void {
    row.replaceChildren(
      h('span', null, t.seenAsBefore, h('strong', null, ctx.me.display_name), t.seenAsAfter),
      h('button', { type: 'button', class: 'btn link', on: { click: edit } }, t.change),
    );
  }

  function edit(): void {
    const input = h('input', {
      type: 'text',
      name: 'display_name',
      maxlength: 50,
      autocomplete: 'nickname',
      required: true,
      value: ctx.me.display_name,
    });
    const name = field(t.yourName, input);
    const save = h('button', { type: 'submit', class: 'btn primary small' }, t.save);
    const cancel = h('button', { type: 'button', class: 'btn secondary small', on: { click: show } }, t.cancel);
    const form = h('form', { class: 'name-form', novalidate: true }, name.el, h('div', { class: 'actions' }, save, cancel));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = input.value.trim();
      if (!value) {
        name.setError(t.enterName);
        input.focus();
        return;
      }
      void busy(save, async () => {
        const { error } = await supabase.from('profiles').update({ display_name: value }).eq('id', ctx.me.id);
        if (error) {
          console.error(error);
          name.setError(t.nameSaveFailed);
          return;
        }
        ctx.onNameChange(value);
        notify(t.nameUpdated);
        show();
        row.querySelector('button')?.focus();
      });
    });
    row.replaceChildren(form);
    input.focus();
    input.select();
  }

  show();
  return row;
}
