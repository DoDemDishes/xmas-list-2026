# papercraft (vendored)

- Source: https://github.com/xikhar/papercraft
- Commit: `30e9aaff8aa244e2237f3ea8921952dcd2e8cda8` (papercraft 0.7.0, 2026-11-28)
- Licence: MIT, see `LICENSE` in this folder
- Copied on 2026-12-03, unmodified:

| File | From | sha256 |
| --- | --- | --- |
| `lib/paperkit-3d.js` | `skills/papercraft/assets/lib/paperkit-3d.js` | `62c4d63a053b888cf5b2c343007b3eb13614e976da719ff7fca74e34d243e9a0` |
| `lib/paperkit-2d.js` | `skills/papercraft/assets/lib/paperkit-2d.js` | `877df515aa0a284d0af8c8b7b3f11bf778343732e00d921b5f7deb6fddd98bf1` |
| `lib/paper-motion.js` | `skills/papercraft/assets/lib/paper-motion.js` | `84f18bbae23a47123f823d76fe6f58de1b83fd8dcece6477015fa03c95a0e6c6` |

The libraries import only `three` and each other. They make no network calls and use no storage or `eval`.
Nothing else from the repository is used: no harness, sound, music, gallery images, Python scripts or
agent instructions.

The `.d.ts` files next to them are ours. They type only the parts that `src/banner/sleigh.ts` uses.

To update, copy the three files from a newer commit, refresh the table above and check the banner still renders.
