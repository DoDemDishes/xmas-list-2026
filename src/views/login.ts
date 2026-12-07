import { supabase } from '../supabase';
import { normalisePassword } from '../password';
import { busy, field, h } from '../dom';

// Email address + the family password. Everyone uses the same password; the email address is what says
// who you are, and only addresses added with scripts/add-members.ts have an account (sign-ups are off).
// Supabase answers a wrong password and an unknown email address with the same error, so this page never
// reveals who is on the list.

export function renderLogin(root: HTMLElement): void {
  const email = h('input', {
    type: 'email',
    name: 'email',
    autocomplete: 'username',
    inputmode: 'email',
    autocapitalize: 'none',
    spellcheck: 'false',
    required: true,
  });
  const password = h('input', {
    type: 'password',
    name: 'password',
    autocomplete: 'current-password',
    autocapitalize: 'none',
    autocorrect: 'off',
    spellcheck: 'false',
    required: true,
  });
  const emailField = field('Your email address', email);
  const passwordField = field('Family password', password, "Capitals and extra spaces don't matter.");

  const show = h('button', { type: 'button', class: 'btn link show-password', 'aria-pressed': 'false' }, 'Show password');
  show.addEventListener('click', () => {
    const visible = password.type === 'password';
    password.type = visible ? 'text' : 'password';
    show.setAttribute('aria-pressed', String(visible));
    show.textContent = visible ? 'Hide password' : 'Show password';
    password.focus();
  });

  const failure = h('p', { class: 'error', role: 'alert' });
  failure.hidden = true;
  const submit = h('button', { type: 'submit', class: 'btn primary block' }, 'Log in');

  const form = h('form', { novalidate: true }, emailField.el, passwordField.el, show, failure, h('div', { class: 'login-actions' }, submit));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    failure.hidden = true;
    emailField.setError(null);
    passwordField.setError(null);

    const address = email.value.trim().toLowerCase();
    const secret = normalisePassword(password.value);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      emailField.setError('Enter your email address.');
      email.focus();
      return;
    }
    if (!secret) {
      passwordField.setError('Enter the family password.');
      password.focus();
      return;
    }

    void busy(submit, async () => {
      const { error } = await supabase.auth.signInWithPassword({ email: address, password: secret });
      if (!error) return; // main.ts takes over when the session starts
      failure.textContent = loginErrorText(error.status, error.code);
      failure.hidden = false;
      if (error.code === 'invalid_credentials') password.select();
    });
  });

  root.replaceChildren(
    h(
      'section',
      { class: 'card login', 'aria-labelledby': 'login-title' },
      h('h2', { id: 'login-title' }, 'Log in'),
      h('p', null, 'Use the email address the family has for you and the family password.'),
      form,
      h('p', { class: 'hint' }, "Don't have the password, or not sure which email? Ask whoever runs the list."),
    ),
  );
}

function loginErrorText(status: number | undefined, code: string | undefined): string {
  if (code === 'invalid_credentials') {
    return "That email address and password don't match. Check the email is the one the family has for you.";
  }
  if (status === 429 || code === 'over_request_rate_limit') {
    return 'Too many tries. Wait a few minutes, then try again.';
  }
  return 'Something went wrong. Check your connection and try again.';
}
