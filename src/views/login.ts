import { supabase } from '../supabase';
import { normalisePassword } from '../password';
import { busy, field, h } from '../dom';
import { t } from '../i18n';

// Email address + the family password. Everyone uses the same password; the email address is what says
// who you are, and only addresses added with scripts/add-members.ts have an account (sign-ups are off).
// Supabase answers a wrong password and an unknown email address with the same error, so this page never
// reveals who is on the list.

/** `email` keeps what was typed when the page is redrawn in another language. */
export function renderLogin(root: HTMLElement, email = ''): void {
  const emailInput = h('input', {
    type: 'email',
    name: 'email',
    autocomplete: 'username',
    inputmode: 'email',
    autocapitalize: 'none',
    spellcheck: 'false',
    required: true,
    value: email,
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
  const emailField = field(t.emailLabel, emailInput);
  const passwordField = field(t.passwordLabel, password, t.passwordHint);

  const show = h('button', { type: 'button', class: 'btn link show-password', 'aria-pressed': 'false' }, t.showPassword);
  show.addEventListener('click', () => {
    const visible = password.type === 'password';
    password.type = visible ? 'text' : 'password';
    show.setAttribute('aria-pressed', String(visible));
    show.textContent = visible ? t.hidePassword : t.showPassword;
    password.focus();
  });

  const failure = h('p', { class: 'error', role: 'alert' });
  failure.hidden = true;
  const submit = h('button', { type: 'submit', class: 'btn primary block' }, t.logIn);

  const form = h('form', { novalidate: true }, emailField.el, passwordField.el, show, failure, h('div', { class: 'login-actions' }, submit));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    failure.hidden = true;
    emailField.setError(null);
    passwordField.setError(null);

    const address = emailInput.value.trim().toLowerCase();
    const secret = normalisePassword(password.value);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      emailField.setError(t.enterEmail);
      emailInput.focus();
      return;
    }
    if (!secret) {
      passwordField.setError(t.enterPassword);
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
      h('h2', { id: 'login-title' }, t.loginTitle),
      h('p', null, t.loginIntro),
      form,
      h('p', { class: 'hint' }, t.loginHelp),
    ),
  );
}

function loginErrorText(status: number | undefined, code: string | undefined): string {
  if (code === 'invalid_credentials') {
    return t.wrongLogin;
  }
  if (status === 429 || code === 'over_request_rate_limit') {
    return t.tooManyTries;
  }
  return t.somethingWrong;
}
