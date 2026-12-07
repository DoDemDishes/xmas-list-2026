// The family password: one memorable password everyone uses, each with their own email address.
//
//   npm run password             # show the current one (from .env.hosted)
//   npm run password -- --new    # make a new one and save it in .env.hosted
//
// A new password only takes effect once you run `npm run members:add:hosted`, which gives it to everyone
// in family.json. Do that to change the password whenever you like (say, after Christmas).
//
// It's a silly sentence, like "37 sneaky penguins juggle sprouts": a number from 2 to 99 and four words, each
// picked at random from 64. That's 98 x 64^4, about 1.6 billion possibilities (~30 bits). Guessing online is
// what matters here, and Supabase allows 30 sign-in attempts per 5 minutes per IP address, and the guesser
// also needs the email address of someone on the list.
import { randomInt } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { normalisePassword } from '../src/password.ts';
import { fail, flag } from './lib/admin.ts';

const FILE = '.env.hosted';

const ADJECTIVES = words(`
  jolly sleepy grumpy sneaky fluffy sparkly cheeky frosty snowy giggly wobbly dizzy chubby merry happy hungry
  noisy bouncy sticky shiny tiny giant golden silver purple spotty fuzzy jumpy lazy clumsy brave bossy
  chilly crunchy festive frozen gentle greedy icy lucky lumpy magic mighty nutty plump polite proud quiet
  rosy rusty silly soggy speedy squeaky sweet tired toasty twinkly wise fancy zesty crispy cuddly royal`);
const CREATURES = words(`
  elves snowmen penguins robins owls puffins otters badgers hedgehogs squirrels foxes bears walruses llamas
  pandas kittens puppies ducks geese hamsters goblins angels grannies uncles aunties pirates wizards ninjas
  robots dragons unicorns trolls teddies mice camels monkeys pigeons turkeys chickens lambs seals beavers
  koalas sloths frogs bunnies kangaroos lobsters crabs snails vikings knights kings queens mermaids yetis
  gnomes pixies fairies shepherds drummers pipers swans giraffes`);
const VERBS = words(`
  juggle steal wrap bake hide chase sniff tickle lick munch nibble hug polish paint knit stack sort count
  smuggle borrow catch kick throw toss carry collect deliver drop eat find fold grab guard hoard launch love
  mash melt mix open peel pinch poke push roast slurp spin squash stir stuff sweep swap taste toast trade
  unwrap wash sell buy shake freeze chew lose fetch`);
const THINGS = words(`
  sprouts crackers puddings presents stockings candles cookies mittens baubles parsnips carrots sausages
  snowballs sleighs bells stars pancakes muffins pies tarts sweets chocolates lollipops socks slippers
  jumpers hats boots gloves teapots spoons pickles turnips onions apples oranges lemons cherries peanuts
  walnuts pretzels waffles noodles dumplings cupcakes lanterns wreaths snowflakes icicles kazoos trumpets
  drums marbles balloons ribbons parcels postcards toffees plums grapes bananas biscuits crumpets brownies`);

function words(list: string): string[] {
  const all = list.trim().split(/\s+/);
  if (all.length !== 64 || new Set(all).size !== 64 || !all.every((w) => /^[a-z]+$/.test(w))) {
    throw new Error(`A word list needs 64 different lower-case words (this one has ${all.length}).`);
  }
  return all;
}

const pick = (list: string[]): string => list[randomInt(list.length)]!;

function newFamilyPassword(): string {
  return [randomInt(2, 100), pick(ADJECTIVES), pick(CREATURES), pick(VERBS), pick(THINGS)].join(' ');
}

/** The password line as it is written into .env.hosted (quoted, because it has spaces). */
function envLine(password: string): string {
  return `FAMILY_PASSWORD="${password}"`;
}

function readCurrent(text: string): string | null {
  const match = /^FAMILY_PASSWORD=(.*)$/m.exec(text);
  const value = match?.[1]?.trim().replace(/^"(.*)"$/, '$1') ?? '';
  return value ? normalisePassword(value) : null;
}

if (!existsSync(FILE)) fail(`${FILE} doesn't exist yet. Copy .env.hosted.example to ${FILE} first.`);
const text = readFileSync(FILE, 'utf8');

if (flag('new')) {
  const password = newFamilyPassword();
  const updated = /^FAMILY_PASSWORD=.*$/m.test(text)
    ? text.replace(/^FAMILY_PASSWORD=.*$/m, envLine(password))
    : `${text.replace(/\n*$/, '\n')}\n# The family password (npm run password -- --new makes a new one)\n${envLine(password)}\n`;
  writeFileSync(FILE, updated);
  console.log(`New family password, saved in ${FILE}:\n\n    ${password}\n`);
  console.log('Nobody has it yet: run  npm run members:add:hosted  to give it to everyone in family.json.');
} else {
  const current = readCurrent(text);
  if (!current) fail(`There's no family password in ${FILE} yet. Make one with:  npm run password -- --new`);
  console.log(`The family password:\n\n    ${current}\n`);
  console.log('Everyone logs in with their own email address and this password.');
}
