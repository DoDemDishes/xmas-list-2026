import { supabase } from '../supabase';
import { busy, h } from '../dom';

// "Sign in with Google" is the only way in. The project allows no sign-ups: Google proves who you are, and
// Supabase lets you in only if that Google account's email address was added with scripts/add-members.ts
// (Supabase then links the Google sign-in to the member's existing account). Anyone else is sent back here
// with error_code=signup_disabled, so they learn only that *their own* Google account isn't on the list.

export type LoginProblem = 'not-on-list' | 'cancelled' | 'failed';

/**
 * If Supabase sent the browser back here after a failed sign-in, works out what went wrong and tidies the
 * address bar. Call it once at start-up. Only known error codes are mapped to our own fixed wording: the
 * error text in the URL is never shown, because anyone can craft a link to this page with any text in it.
 */
export function takeLoginProblem(): LoginProblem | null {
  const query = new URLSearchParams(location.search);
  const fragment = new URLSearchParams(location.hash.replace(/^#/, ''));
  const read = (key: string): string | null => query.get(key) ?? fragment.get(key);
  const error = read('error');
  const code = read('error_code');
  if (!error && !code) return null;
  history.replaceState(null, '', location.pathname);
  if (code === 'signup_disabled') return 'not-on-list';
  if (error === 'access_denied') return 'cancelled';
  return 'failed';
}

async function startGoogleSignIn(): Promise<boolean> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      // Back to the front page of this site; supabase-js finishes the sign-in from the ?code= it brings.
      redirectTo: new URL(import.meta.env.BASE_URL, location.origin).href,
      // Always show Google's account chooser, so someone with a work and a personal account can pick.
      queryParams: { prompt: 'select_account' },
    },
  });
  // On success the browser is already on its way to Google.
  return !error;
}

export function renderLogin(root: HTMLElement, problem: LoginProblem | null = null): void {
  const failure = h('p', { class: 'error', role: 'alert' });
  failure.hidden = true;
  const showFailure = (text: string): void => {
    failure.textContent = text;
    failure.hidden = false;
  };

  const button = h(
    'button',
    { type: 'button', class: 'btn google block' },
    googleMark(),
    problem === 'not-on-list' ? 'Try another Google account' : 'Continue with Google',
  );
  button.addEventListener('click', () => {
    failure.hidden = true;
    void busy(button, async () => {
      if (!(await startGoogleSignIn())) {
        showFailure("Couldn't start Google sign-in. Check your connection and try again.");
      }
    });
  });

  let title = 'Log in';
  let intro = 'Use the Google account with the email address the family has for you.';
  if (problem === 'not-on-list') {
    title = "That Google account isn't on the list";
    intro =
      "The Google account you picked uses an email address that isn't on the family list. Try another " +
      "Google account, or ask whoever runs the list to add the address you use with Google.";
  } else if (problem === 'cancelled') {
    showFailure('Google sign-in was cancelled. You can try again whenever you like.');
  } else if (problem === 'failed') {
    showFailure('Something went wrong signing in with Google. Please try again.');
  }

  root.replaceChildren(
    h(
      'section',
      { class: 'card login', 'aria-labelledby': 'login-title' },
      h('h2', { id: 'login-title' }, title),
      h('p', null, intro),
      failure,
      h('div', { class: 'login-actions' }, button),
      h('p', { class: 'hint' }, 'Google only tells this site your name and email address.'),
    ),
  );
  if (problem) button.focus();
}

/** Google's "G" mark, drawn inline (no image request; the CSP allows no third-party images). */
function googleMark(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const paths: [string, string][] = [
    ['#EA4335', 'M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z'],
    ['#4285F4', 'M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z'],
    ['#FBBC05', 'M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z'],
    ['#34A853', 'M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z'],
  ];
  for (const [fill, d] of paths) {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('fill', fill);
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}
