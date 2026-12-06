import './styles.css';
import { supabase, type Me } from './supabase';
import { h, loading } from './dom';
import { renderLogin, takeLoginProblem } from './views/login';
import { renderMyList } from './views/my-list';
import { renderFamily } from './views/family';

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('#app is missing from index.html');
const root: HTMLElement = app;

type Route = 'mine' | 'family';
const ROUTES: Record<string, Route> = { '#/mine': 'mine', '#/family': 'family' };
const SITE_NAME = 'Not So Secret Santa';

// A failed Google sign-in comes back with ?error=... in the URL. Read it before anything else looks at the URL.
let loginProblem = takeLoginProblem();

// undefined until Supabase tells us whether there's a session.
let currentUserId: string | null | undefined;
let me: Me | null = null;

supabase.auth.onAuthStateChange((_event, session) => {
  const userId = session?.user.id ?? null;
  // Token refreshes fire this too; only redraw when the person changes.
  if (userId === currentUserId) return;
  currentUserId = userId;
  // supabase-js advises against awaiting its own calls inside this callback.
  setTimeout(() => void onUserChanged(userId), 0);
});

async function onUserChanged(userId: string | null): Promise<void> {
  me = null;
  if (!userId) {
    document.title = SITE_NAME;
    renderLogin(root, loginProblem);
    loginProblem = null;
    return;
  }
  root.replaceChildren(loading());

  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, is_admin')
    .eq('id', userId)
    .maybeSingle();
  if (userId !== currentUserId) return; // logged out meanwhile

  if (error) {
    console.error(error);
    root.replaceChildren(
      h(
        'section',
        { class: 'card' },
        h('p', null, "Couldn't load your account."),
        h('button', { type: 'button', class: 'btn secondary', on: { click: () => void onUserChanged(userId) } }, 'Try again'),
        h('button', { type: 'button', class: 'btn link', on: { click: () => void logOut() } }, 'Log out'),
      ),
    );
    return;
  }
  if (!data) {
    // Logged in, but no profile: not (or no longer) on the family list.
    root.replaceChildren(
      h(
        'section',
        { class: 'card' },
        h('h2', null, "You're not on the family list"),
        h('p', null, 'Ask whoever runs the list to add you.'),
        h('button', { type: 'button', class: 'btn secondary', on: { click: () => void logOut() } }, 'Log out'),
      ),
    );
    return;
  }
  me = data;
  showRoute();
}

function currentRoute(): Route {
  const route = ROUTES[location.hash];
  if (route) return route;
  history.replaceState(null, '', '#/mine');
  return 'mine';
}

window.addEventListener('hashchange', () => {
  if (me) showRoute();
});

function showRoute(): void {
  if (!me) return;
  const route = currentRoute();
  const greeting = h('span', { class: 'whoami-name' }, me.display_name);
  const view = h('div', { class: 'view' });

  const tab = (href: string, label: string, active: boolean): HTMLElement =>
    h('a', { href, class: 'tab', 'aria-current': active ? 'page' : false }, label);

  root.replaceChildren(
    h(
      'div',
      { class: 'whoami' },
      h('span', null, 'Hi, ', greeting),
      h('button', { type: 'button', class: 'btn link', on: { click: () => void logOut() } }, 'Log out'),
    ),
    h(
      'nav',
      { class: 'tabs', 'aria-label': 'Lists' },
      tab('#/mine', 'My list', route === 'mine'),
      tab('#/family', 'Family', route === 'family'),
    ),
    view,
  );

  if (route === 'mine') {
    renderMyList(view, {
      me,
      onNameChange: (name) => {
        if (me) me.display_name = name;
        greeting.textContent = name;
      },
    });
  } else {
    renderFamily(view, { me });
  }
  document.title = `${route === 'mine' ? 'My list' : 'Family'} · ${SITE_NAME}`;
}

async function logOut(): Promise<void> {
  // 'local' only ends this device's session; your phone stays logged in.
  await supabase.auth.signOut({ scope: 'local' });
}

// ---- Decoration --------------------------------------------------------------
// The snow and the papercraft sleigh are lazy chunks (three.js lives there), loaded once the page has
// painted and the browser is idle, so they never hold up the login form or the lists. Data Saver skips them.

function startDecor(): void {
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  if (saveData) return;
  const snowCanvas = document.querySelector<HTMLCanvasElement>('#bg');
  const banner = document.querySelector<HTMLElement>('.sky-banner');
  if (snowCanvas) {
    import('./background/snow')
      .then(({ startSnow }) => startSnow(snowCanvas))
      .catch((error: unknown) => console.info('Snow is off.', error));
  }
  if (banner) {
    import('./banner/sleigh')
      .then(({ startSleigh }) => startSleigh(banner))
      .catch((error: unknown) => console.info('Sleigh banner is off.', error));
  }
}

function whenIdle(fn: () => void): void {
  if ('requestIdleCallback' in window) window.requestIdleCallback(fn, { timeout: 2500 });
  else setTimeout(fn, 400);
}

if (document.readyState === 'complete') whenIdle(startDecor);
else window.addEventListener('load', () => whenIdle(startDecor), { once: true });
