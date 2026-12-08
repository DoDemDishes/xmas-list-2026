import type { Item } from '../supabase';
import { field, h, safeHttpUrl } from '../dom';
import { t } from '../i18n';

export type ItemValues = Pick<Item, 'title' | 'url' | 'notes' | 'price'>;

const LIMITS = { title: 200, notes: 2000, price: 50 } as const;

/**
 * The add/edit form for one wishlist idea. `onSave` returns an error message
 * to show, or null when it worked.
 */
export function itemForm(opts: {
  initial?: ItemValues;
  submitLabel: string;
  onSave: (values: ItemValues) => Promise<string | null>;
  onCancel?: () => void;
}): HTMLFormElement {
  const init = opts.initial;

  const titleInput = h('input', {
    type: 'text',
    name: 'title',
    required: true,
    maxlength: LIMITS.title,
    autocomplete: 'off',
    value: init?.title ?? '',
  });
  const urlInput = h('input', {
    type: 'text',
    name: 'url',
    inputmode: 'url',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    placeholder: 'https://…',
    value: init?.url ?? '',
  });
  const priceInput = h('input', {
    type: 'text',
    name: 'price',
    maxlength: LIMITS.price,
    autocomplete: 'off',
    placeholder: t.pricePlaceholder,
    value: init?.price ?? '',
  });
  const notesInput = h(
    'textarea',
    { name: 'notes', rows: 3, maxlength: LIMITS.notes, placeholder: t.notesPlaceholder },
    init?.notes ?? '',
  );

  const title = field(t.titleLabel, titleInput);
  const url = field(t.linkLabel, urlInput);
  const price = field(t.priceLabel, priceInput);
  const notes = field(t.notesLabel, notesInput);
  const formError = h('p', { class: 'error', role: 'alert', hidden: true });

  const submit = h('button', { type: 'submit', class: 'btn primary' }, opts.submitLabel);
  const cancel = opts.onCancel
    ? h('button', { type: 'button', class: 'btn secondary', on: { click: () => opts.onCancel?.() } }, t.cancel)
    : null;

  const form = h(
    'form',
    { class: 'item-form', novalidate: true },
    title.el,
    url.el,
    price.el,
    notes.el,
    formError,
    h('div', { class: 'actions' }, submit, cancel),
  );

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    formError.hidden = true;

    const titleValue = titleInput.value.trim();
    const urlRaw = urlInput.value.trim();
    const normalisedUrl = urlRaw ? safeHttpUrl(urlRaw) : null;
    const priceValue = priceInput.value.trim();
    const notesValue = notesInput.value.trim();

    title.setError(titleValue ? null : t.titleMissing);
    url.setError(urlRaw && !normalisedUrl ? t.badLink : null);
    const firstInvalid = !titleValue ? titleInput : urlRaw && !normalisedUrl ? urlInput : null;
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }
    if (normalisedUrl) urlInput.value = normalisedUrl;

    submit.disabled = true;
    cancel?.setAttribute('disabled', '');
    void opts
      .onSave({
        title: titleValue,
        url: normalisedUrl,
        price: priceValue || null,
        notes: notesValue || null,
      })
      .then((error) => {
        if (error) {
          formError.textContent = error;
          formError.hidden = false;
        }
      })
      .finally(() => {
        submit.disabled = false;
        cancel?.removeAttribute('disabled');
      });
  });

  return form;
}
