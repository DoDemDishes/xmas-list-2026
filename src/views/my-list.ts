import { supabase, type Item, type Me } from '../supabase';
import { busy, extLink, field, h, hostOf, loading, notify } from '../dom';
import { itemForm, type ItemValues } from './item-form';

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
      h('h2', null, 'My wishlist'),
      h(
        'p',
        null,
        "Add things you'd love, with a link if you have one. You'll never see what's been claimed, so the surprise stays a surprise.",
      ),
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
          h('p', null, "Couldn't load your list."),
          h('button', { type: 'button', class: 'btn secondary', on: { click: () => void load() } }, 'Try again'),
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
      listEl.replaceChildren(h('p', { class: 'empty' }, 'Your list is empty. Add your first idea above.'));
      return;
    }
    listEl.replaceChildren(
      h('h3', { class: 'list-heading' }, `${items.length} ${items.length === 1 ? 'idea' : 'ideas'}`),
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
        '+ Add an idea',
      );
      addSlot.replaceChildren(openButton);
      return;
    }
    const form = itemForm({
      submitLabel: 'Add to my list',
      onSave: async (values) => {
        const { error } = await supabase.from('items').insert(values);
        if (error) return saveError(error);
        notify('Added to your list.');
        await load();
        addSlot.querySelector('input')?.focus();
        return null;
      },
      onCancel: items.length > 0 ? () => renderAdd(false) : undefined,
    });
    addSlot.replaceChildren(h('section', { class: 'card' }, h('h3', null, 'Add an idea'), form));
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
          'Edit',
        ),
        h('button', { type: 'button', class: 'btn quiet small', on: { click: showConfirm } }, 'Delete'),
      );
    }

    function showConfirm(): void {
      const yes = h('button', { type: 'button', class: 'btn danger small' }, 'Yes, delete');
      const no = h('button', { type: 'button', class: 'btn secondary small' }, 'Keep it');
      yes.addEventListener('click', () => {
        void busy(yes, async () => {
          const { error } = await supabase.from('items').delete().eq('id', item.id);
          if (error) {
            console.error(error);
            notify("Couldn't delete that. Please try again.", 'error');
            return;
          }
          notify('Deleted.');
          await load();
        });
      });
      no.addEventListener('click', () => {
        showDefaultActions();
        actions.querySelector('button')?.focus();
      });
      actions.replaceChildren(h('span', { class: 'confirm-text' }, 'Delete this idea?'), yes, no);
      no.focus();
    }

    showDefaultActions();
    return h('article', { class: 'card item', 'data-item': item.id }, ...itemBody(item), actions);
  }

  function editCard(item: Item): HTMLElement {
    const form = itemForm({
      initial: item,
      submitLabel: 'Save',
      onSave: async (values: ItemValues) => {
        const { error } = await supabase.from('items').update(values).eq('id', item.id);
        if (error) return saveError(error);
        editingId = null;
        notify('Saved.');
        await load();
        return null;
      },
      onCancel: () => {
        editingId = null;
        draw();
      },
    });
    return h('article', { class: 'card item editing', 'data-item': item.id }, h('h3', null, 'Edit idea'), form);
  }

  void load();
}

/** Title, price, link and notes: shared with the family view. */
export function itemBody(item: Pick<Item, 'title' | 'url' | 'price' | 'notes'>): HTMLElement[] {
  const parts: HTMLElement[] = [h('h3', { class: 'item-title' }, item.title)];
  const price = item.price ? h('span', { class: 'price' }, item.price) : null;
  const link = extLink(item.url, `${hostOf(item.url ?? '') || 'Open link'} ↗`, { class: 'item-link' });
  if (price || link) parts.push(h('p', { class: 'item-meta' }, price, link));
  if (item.notes) parts.push(h('p', { class: 'item-notes' }, item.notes));
  return parts;
}

function saveError(error: { code?: string; message: string }): string {
  console.error(error);
  if (error.code === '23514') return 'Something in the form is too long or not allowed. Please check it.';
  return "Couldn't save. Please try again.";
}

function nameRow(ctx: MyListContext): HTMLElement {
  const row = h('div', { class: 'name-row' });

  function show(): void {
    row.replaceChildren(
      h('span', null, 'The family sees you as ', h('strong', null, ctx.me.display_name), '.'),
      h('button', { type: 'button', class: 'btn link', on: { click: edit } }, 'Change'),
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
    const name = field('Your name', input);
    const save = h('button', { type: 'submit', class: 'btn primary small' }, 'Save');
    const cancel = h('button', { type: 'button', class: 'btn secondary small', on: { click: show } }, 'Cancel');
    const form = h('form', { class: 'name-form', novalidate: true }, name.el, h('div', { class: 'actions' }, save, cancel));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = input.value.trim();
      if (!value) {
        name.setError('Please enter a name.');
        input.focus();
        return;
      }
      void busy(save, async () => {
        const { error } = await supabase.from('profiles').update({ display_name: value }).eq('id', ctx.me.id);
        if (error) {
          console.error(error);
          name.setError("Couldn't save your name. Please try again.");
          return;
        }
        ctx.onNameChange(value);
        notify('Name updated.');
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
