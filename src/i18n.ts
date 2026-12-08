// The site's text in English and Polish.
//
// The language is chosen per device: the flag switch in the banner saves a choice; without one, a phone set
// to Polish gets Polish; everyone else gets English. Views read their text from `t` at render time. It's a live
// binding, so after setLang() every import of `t` sees the new language, and main.ts redraws the screen.
//
// Polish note: names typed by the family can't be declined (Anna -> Anny), and Polish past tenses show the
// speaker's gender. So the Polish text keeps names in the nominative ("Zarezerwowane: Anna") and is worded so
// it never needs to know anyone's gender.

export type Lang = 'en' | 'pl';
export const LANGS: readonly Lang[] = ['en', 'pl'];
/** Each language's name in itself, for the switch's labels. */
export const LANG_NAMES: Record<Lang, string> = { en: 'English', pl: 'Polski' };

const STORAGE_KEY = 'lang';

const enIdeas = (n: number): string => `${n} ${n === 1 ? 'idea' : 'ideas'}`;

/** Polish plural forms: 1 pomysł, 2–4 pomysły (also 22–24, 32–34, …), 5–21 pomysłów (also 25–31, …). */
function polishPlural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const units = n % 10;
  const tens = n % 100;
  return units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many;
}
const plIdeas = (n: number): string => `${n} ${polishPlural(n, 'pomysł', 'pomysły', 'pomysłów')}`;

const en = {
  siteName: 'Not So Secret Santa',
  languageGroup: 'Language',
  loading: 'Loading…',
  tryAgain: 'Try again',
  logOut: 'Log out',
  cancel: 'Cancel',
  save: 'Save',
  saved: 'Saved.',
  delete: 'Delete',
  deleted: 'Deleted.',
  deleteFailed: "Couldn't delete that. Please try again.",
  someone: 'someone',

  // Log in
  loginTitle: 'Log in',
  loginIntro: 'Use the email address the family has for you and the family password.',
  emailLabel: 'Your email address',
  passwordLabel: 'Family password',
  passwordHint: "Capitals and extra spaces don't matter.",
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  logIn: 'Log in',
  loginHelp: "Don't have the password, or not sure which email? Ask whoever runs the list.",
  enterEmail: 'Enter your email address.',
  enterPassword: 'Enter the family password.',
  wrongLogin: "That email address and password don't match. Check the email is the one the family has for you.",
  tooManyTries: 'Too many tries. Wait a few minutes, then try again.',
  somethingWrong: 'Something went wrong. Check your connection and try again.',

  // Account and tabs
  accountLoadFailed: "Couldn't load your account.",
  notOnListTitle: "You're not on the family list",
  notOnListText: 'Ask whoever runs the list to add you.',
  hi: 'Hi, ',
  tabsLabel: 'Lists',
  myListTab: 'My list',
  familyTab: 'Family',

  // My list
  myListTitle: 'My wishlist',
  myListIntro:
    "Add things you'd love, with a link if you have one. You'll never see what's been claimed, so the surprise stays a surprise.",
  myListLoadFailed: "Couldn't load your list.",
  myListEmpty: 'Your list is empty. Add your first idea above.',
  ideas: enIdeas,
  addIdeaButton: '+ Add an idea',
  addIdeaTitle: 'Add an idea',
  addToList: 'Add to my list',
  added: 'Added to your list.',
  edit: 'Edit',
  editIdeaTitle: 'Edit idea',
  deleteIdeaQuestion: 'Delete this idea?',
  yesDelete: 'Yes, delete',
  keepIt: 'Keep it',
  openLink: 'Open link',
  saveInvalid: 'Something in the form is too long or not allowed. Please check it.',
  saveFailed: "Couldn't save. Please try again.",
  seenAsBefore: 'The family sees you as ',
  seenAsAfter: '.',
  change: 'Change',
  yourName: 'Your name',
  enterName: 'Please enter a name.',
  nameSaveFailed: "Couldn't save your name. Please try again.",
  nameUpdated: 'Name updated.',

  // The add/edit form
  titleLabel: 'What would you like?',
  linkLabel: 'Link (optional)',
  priceLabel: 'Price (optional)',
  notesLabel: 'Notes (optional)',
  pricePlaceholder: 'e.g. about €25',
  notesPlaceholder: 'Size, colour, anything that helps',
  titleMissing: 'Give it a short name.',
  badLink: "That doesn't look like a web link. Paste the full address, starting with https://",

  // Family
  familyTitle: "Everyone's lists",
  familyIntro:
    "Tap Claim when you're getting something, so nobody buys it twice. The person whose list it is can never see claims.",
  familyLoadFailed: "Couldn't load the family lists.",
  nobodyElse: 'Nobody else is on the family list yet.',
  yourClaimsTitle: "You're getting",
  forWhom: (name: string) => ` for ${name}`,
  nothingYet: 'nothing yet',
  personSummary: (ideas: number, free: number) => `${enIdeas(ideas)} · ${free} still free`,
  personEmpty: (name: string) => `${name} hasn't added anything yet.`,
  claim: 'Claim',
  claimTaken: 'Someone just claimed this one.',
  claimGone: 'That idea was just removed from the list.',
  claimFailed: "Couldn't claim that. Please try again.",
  claimed: (owner: string) => `Claimed. ${owner} won't see it.`,
  unclaim: 'Un-claim',
  unclaimFailed: "Couldn't un-claim that. Please try again.",
  unclaimed: 'Un-claimed. Someone else can get it now.',
  claimedByYou: 'Claimed by you',
  claimedBy: (name: string) => `Claimed by ${name}`,
  adminDelete: 'Delete (admin)',
  adminDeleteQuestion: (owner: string) => `Delete from ${owner}'s list for everyone?`,
};

export type Messages = typeof en;

const pl: Messages = {
  siteName: 'Nie taki tajny Mikołaj',
  languageGroup: 'Język',
  loading: 'Wczytywanie…',
  tryAgain: 'Spróbuj ponownie',
  logOut: 'Wyloguj się',
  cancel: 'Anuluj',
  save: 'Zapisz',
  saved: 'Zapisano.',
  delete: 'Usuń',
  deleted: 'Usunięto.',
  deleteFailed: 'Nie udało się usunąć. Spróbuj ponownie.',
  someone: 'ktoś',

  loginTitle: 'Zaloguj się',
  loginIntro: 'Wpisz adres e-mail, który ma dla Ciebie rodzina, i rodzinne hasło.',
  emailLabel: 'Twój adres e-mail',
  passwordLabel: 'Rodzinne hasło',
  passwordHint: 'Wielkość liter i dodatkowe spacje nie mają znaczenia.',
  showPassword: 'Pokaż hasło',
  hidePassword: 'Ukryj hasło',
  logIn: 'Zaloguj się',
  loginHelp: 'Nie masz hasła albo nie wiesz, który e-mail podać? Zapytaj osobę, która prowadzi listę.',
  enterEmail: 'Wpisz swój adres e-mail.',
  enterPassword: 'Wpisz rodzinne hasło.',
  wrongLogin: 'Ten adres e-mail i hasło do siebie nie pasują. Sprawdź, czy to ten e-mail, który ma dla Ciebie rodzina.',
  tooManyTries: 'Za dużo prób. Odczekaj kilka minut i spróbuj ponownie.',
  somethingWrong: 'Coś poszło nie tak. Sprawdź połączenie i spróbuj ponownie.',

  accountLoadFailed: 'Nie udało się wczytać Twojego konta.',
  notOnListTitle: 'Nie ma Cię na rodzinnej liście',
  notOnListText: 'Poproś osobę, która prowadzi listę, o dodanie Cię.',
  hi: 'Cześć, ',
  tabsLabel: 'Listy',
  myListTab: 'Moja lista',
  familyTab: 'Rodzina',

  myListTitle: 'Moja lista życzeń',
  myListIntro:
    'Dodaj to, co sprawiłoby Ci radość, najlepiej z linkiem. Nigdy nie zobaczysz, co ktoś zarezerwował, więc niespodzianka zostanie niespodzianką.',
  myListLoadFailed: 'Nie udało się wczytać Twojej listy.',
  myListEmpty: 'Twoja lista jest pusta. Dodaj pierwszy pomysł powyżej.',
  ideas: plIdeas,
  addIdeaButton: '+ Dodaj pomysł',
  addIdeaTitle: 'Nowy pomysł',
  addToList: 'Dodaj do listy',
  added: 'Dodano do Twojej listy.',
  edit: 'Edytuj',
  editIdeaTitle: 'Edytuj pomysł',
  deleteIdeaQuestion: 'Usunąć ten pomysł?',
  yesDelete: 'Tak, usuń',
  keepIt: 'Zostaw',
  openLink: 'Otwórz link',
  saveInvalid: 'Coś w formularzu jest za długie albo niedozwolone. Sprawdź, proszę.',
  saveFailed: 'Nie udało się zapisać. Spróbuj ponownie.',
  seenAsBefore: 'Rodzina widzi Cię jako ',
  seenAsAfter: '.',
  change: 'Zmień',
  yourName: 'Twoje imię',
  enterName: 'Wpisz imię.',
  nameSaveFailed: 'Nie udało się zapisać imienia. Spróbuj ponownie.',
  nameUpdated: 'Zmieniono imię.',

  titleLabel: 'Co chcesz dostać?',
  linkLabel: 'Link (opcjonalnie)',
  priceLabel: 'Cena (opcjonalnie)',
  notesLabel: 'Uwagi (opcjonalnie)',
  pricePlaceholder: 'np. ok. 100 zł',
  notesPlaceholder: 'Rozmiar, kolor, wszystko, co pomoże',
  titleMissing: 'Wpisz krótką nazwę.',
  badLink: 'To nie wygląda na link. Wklej pełny adres zaczynający się od https://',

  familyTitle: 'Listy rodziny',
  familyIntro:
    'Kliknij „Zarezerwuj”, gdy coś kupujesz, żeby nikt nie kupił tego drugi raz. Osoba, do której należy lista, nigdy nie widzi rezerwacji.',
  familyLoadFailed: 'Nie udało się wczytać list rodziny.',
  nobodyElse: 'Na rodzinnej liście nie ma jeszcze nikogo poza Tobą.',
  yourClaimsTitle: 'Twoje rezerwacje',
  forWhom: (name: string) => ` – ${name}`,
  nothingYet: 'jeszcze nic',
  personSummary: (ideas: number, free: number) => `${plIdeas(ideas)} · wolne: ${free}`,
  personEmpty: () => 'Na tej liście jeszcze nic nie ma.',
  claim: 'Zarezerwuj',
  claimTaken: 'Ktoś właśnie to zarezerwował.',
  claimGone: 'Ten pomysł właśnie zniknął z listy.',
  claimFailed: 'Nie udało się zarezerwować. Spróbuj ponownie.',
  claimed: (owner: string) => `Zarezerwowano. ${owner} tego nie zobaczy.`,
  unclaim: 'Anuluj rezerwację',
  unclaimFailed: 'Nie udało się anulować rezerwacji. Spróbuj ponownie.',
  unclaimed: 'Rezerwacja anulowana. Teraz może to kupić ktoś inny.',
  claimedByYou: 'Twoja rezerwacja',
  claimedBy: (name: string) => `Zarezerwowane: ${name}`,
  adminDelete: 'Usuń (admin)',
  adminDeleteQuestion: (owner: string) => `Usunąć z listy: ${owner}? Zniknie u wszystkich.`,
};

const MESSAGES: Record<Lang, Messages> = { en, pl };

function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && (LANGS as readonly string[]).includes(value);
}

function savedLang(): Lang | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isLang(value) ? value : null;
  } catch {
    return null; // private mode or blocked storage: fall back to the device language
  }
}

function deviceLang(): Lang {
  for (const tag of navigator.languages ?? [navigator.language]) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLang(base)) return base;
  }
  return 'en';
}

export let lang: Lang = savedLang() ?? deviceLang();
export let t: Messages = MESSAGES[lang];
document.documentElement.lang = lang;

const listeners = new Set<() => void>();

/** Called after the language changes, so the screen can be redrawn. */
export function onLangChange(listener: () => void): void {
  listeners.add(listener);
}

export function setLang(next: Lang): void {
  if (next === lang) return;
  lang = next;
  t = MESSAGES[next];
  document.documentElement.lang = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Not saved: the switch still works until the page is closed.
  }
  for (const listener of listeners) listener();
}
