import { isAuthApiError } from '@supabase/supabase-js';
import { supabase } from '../supabase';
import { busy, field, h } from '../dom';

// Two steps: email → 6-digit code. No magic links anywhere.
//
// Every email gets the same message, whether or not it's on the family list.
// (Supabase's API does answer unknown emails differently, so this hides
// membership from the page, not from someone reading network traffic. See
// the README.)

const SENT_MESSAGE = "If you're on the family list, a code is on its way";
const CODE_LIFETIME_MS = 60 * 60 * 1000;
const RESEND_GAP_S = 60;
const PENDING_KEY = 'wishlist.pendingLogin';

// Remember the step-2 state for this tab, so switching to the mail app on a
// phone (which can reload the page) doesn't throw you back to step 1.
type Pending = { email: string; sentAt: number; resendAt: number };

function readPending(): Pending | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<Pending>;
    if (typeof p.email !== 'string' || typeof p.sentAt !== 'number' || typeof p.resendAt !== 'number') {
      return null;
    }
    if (Date.now() - p.sentAt > CODE_LIFETIME_MS) return null;
    return { email: p.email, sentAt: p.sentAt, resendAt: p.resendAt };
  } catch {
    return null;
  }
}

function writePending(p: Pending): void {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(p));
  } catch {
    // Private mode etc.: the flow still works, it just won't survive a reload.
  }
}

export function clearPendingLogin(): void {
  try {
    sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // ignore
  }
}

type SendResult =
  | { kind: 'sent' }
  | { kind: 'wait'; seconds: number }
  | { kind: 'invalid' }
  | { kind: 'offline' }
  | { kind: 'server' };

async function sendCode(email: string): Promise<SendResult> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false },
  });
  if (!error) return { kind: 'sent' };
  if (!isAuthApiError(error) || !error.status) return { kind: 'offline' };
  if (error.status === 429) {
    const match = /(\d+)\s*second/i.exec(error.message);
    return { kind: 'wait', seconds: match ? Number(match[1]) : RESEND_GAP_S };
  }
  if (error.status >= 500) return { kind: 'server' };
  if (error.code === 'validation_failed' || error.code === 'email_address_invalid') {
    return { kind: 'invalid' };
  }
  // Unknown email (otp_disabled) and anything else: same answer as success.
  return { kind: 'sent' };
}

function messageFor(result: Exclude<SendResult, { kind: 'sent' }>): string {
  switch (result.kind) {
    case 'wait':
      return `A code was sent very recently. You can ask for another in ${result.seconds} seconds.`;
    case 'invalid':
      return "That doesn't look like an email address.";
    case 'offline':
      return "Can't reach the server. Check your connection and try again.";
    case 'server':
      return "We couldn't send the email just now. Please try again in a few minutes.";
  }
}

export function renderLogin(root: HTMLElement): void {
  const pending = readPending();
  if (pending) renderCodeStep(root, pending);
  else renderEmailStep(root);
}

function renderEmailStep(root: HTMLElement, prefill = ''): void {
  const input = h('input', {
    type: 'email',
    name: 'email',
    autocomplete: 'email',
    inputmode: 'email',
    autocapitalize: 'off',
    spellcheck: 'false',
    required: true,
    value: prefill,
  });
  const email = field('Your email', input);
  const submit = h('button', { type: 'submit', class: 'btn primary block' }, 'Send me a code');

  const form = h(
    'form',
    {
      novalidate: true,
      on: {
        submit: (event) => {
          event.preventDefault();
          const value = input.value.trim().toLowerCase();
          if (!value || !input.checkValidity()) {
            email.setError('Please enter your email address.');
            input.focus();
            return;
          }
          email.setError(null);
          void busy(submit, async () => {
            const result = await sendCode(value);
            if (result.kind === 'sent') {
              const now = Date.now();
              const p = { email: value, sentAt: now, resendAt: now + RESEND_GAP_S * 1000 };
              writePending(p);
              renderCodeStep(root, p);
            } else if (result.kind === 'wait') {
              // A code went out moments ago; let them type it in.
              const now = Date.now();
              const p = { email: value, sentAt: now, resendAt: now + result.seconds * 1000 };
              writePending(p);
              renderCodeStep(root, p, 'A code was sent very recently. Use the one in your inbox.');
            } else {
              email.setError(messageFor(result));
            }
          });
        },
      },
    },
    email.el,
    submit,
  );

  root.replaceChildren(
    h(
      'section',
      { class: 'card login', 'aria-labelledby': 'login-title' },
      h('h2', { id: 'login-title' }, 'Log in'),
      h('p', null, "Enter the email address the family has for you. We'll send you a 6-digit code."),
      form,
    ),
  );
  input.focus();
}

function renderCodeStep(root: HTMLElement, pending: Pending, note?: string): void {
  let state = pending;
  let verifying = false;

  const status = h('p', { class: 'status', role: 'status' }, `${SENT_MESSAGE} to `, h('strong', null, state.email), '.');
  const input = h('input', {
    type: 'text',
    name: 'code',
    inputmode: 'numeric',
    autocomplete: 'one-time-code',
    pattern: '[0-9]*',
    enterkeyhint: 'go',
    class: 'code-input',
    required: true,
  });
  const code = field('6-digit code', input, note ?? 'It can take a minute to arrive. Check spam too.');
  const submit = h('button', { type: 'submit', class: 'btn primary block' }, 'Log in');
  const resend = h('button', { type: 'button', class: 'btn secondary block' }, 'Send a new code');
  const back = h('button', { type: 'button', class: 'btn link' }, 'Use a different email');

  async function verify(): Promise<void> {
    const token = input.value.replace(/\D/g, '');
    if (token.length !== 6) {
      code.setError('The code has 6 digits.');
      input.focus();
      return;
    }
    if (verifying) return;
    verifying = true;
    code.setError(null);
    await busy(submit, async () => {
      const { error } = await supabase.auth.verifyOtp({ email: state.email, token, type: 'email' });
      if (!error) return; // main.ts takes over via onAuthStateChange.
      if (isAuthApiError(error) && error.status === 429) {
        code.setError('Too many tries. Please wait a few minutes and try again.');
      } else if (!isAuthApiError(error) || !error.status) {
        code.setError("Can't reach the server. Check your connection and try again.");
      } else {
        code.setError("That code didn't work. Use the code from the newest email, or send a new one.");
        input.select();
      }
    }).finally(() => {
      verifying = false;
    });
  }

  input.addEventListener('input', () => {
    // People paste "123 456" or "123-456"; keep the digits.
    const digits = input.value.replace(/\D/g, '').slice(0, 6);
    if (digits !== input.value) input.value = digits;
    if (digits.length === 6) void verify();
  });

  const form = h(
    'form',
    {
      novalidate: true,
      on: {
        submit: (event) => {
          event.preventDefault();
          void verify();
        },
      },
    },
    code.el,
    submit,
  );

  // Countdown on the resend button.
  function tick(): void {
    if (!resend.isConnected) {
      clearInterval(timer);
      return;
    }
    const left = Math.ceil((state.resendAt - Date.now()) / 1000);
    if (left > 0) {
      resend.disabled = true;
      resend.textContent = `Send a new code (${left}s)`;
    } else if (resend.getAttribute('aria-busy') !== 'true') {
      resend.disabled = false;
      resend.textContent = 'Send a new code';
    }
  }
  const timer = setInterval(tick, 1000);

  resend.addEventListener('click', () => {
    void busy(resend, async () => {
      const result = await sendCode(state.email);
      const now = Date.now();
      if (result.kind === 'sent') {
        state = { email: state.email, sentAt: now, resendAt: now + RESEND_GAP_S * 1000 };
        writePending(state);
        code.setError(null);
        status.replaceChildren(
          'A new code is on its way to ',
          h('strong', null, state.email),
          '. Use the code from the newest email.',
        );
        input.value = '';
        input.focus();
      } else if (result.kind === 'wait') {
        state = { ...state, resendAt: now + result.seconds * 1000 };
        writePending(state);
        code.setError(messageFor(result));
      } else {
        code.setError(messageFor(result));
      }
    }).finally(tick);
  });

  back.addEventListener('click', () => {
    clearInterval(timer);
    clearPendingLogin();
    renderEmailStep(root, state.email);
  });

  root.replaceChildren(
    h(
      'section',
      { class: 'card login', 'aria-labelledby': 'login-title' },
      h('h2', { id: 'login-title' }, 'Check your email'),
      status,
      form,
      h('div', { class: 'login-extra' }, resend, back),
    ),
  );
  tick();
  input.focus();
}
