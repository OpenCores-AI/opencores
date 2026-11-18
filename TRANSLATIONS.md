# Translations

The interface, the `opencores` command and the installer are translated into 15 languages.
English (`lib/i18n/locales/en.json`) is the source. Every other language is one file next
to it, with the same keys. `npm run check:i18n` (also run before every build) fails when a
key is missing, when the `{placeholders}` or `%s` differ from English, or when a plural has
no `other` form.

None of the translations has been reviewed by a native speaker. They were written by an AI
model working from the English text and the glossary note at the top of each file. They are
meant to be understandable, not polished. All of these need native review:

| Code | Language | Direction | Review |
| --- | --- | --- | --- |
| de | German | left to right | needed |
| fr | French | left to right | needed |
| es-419 | Spanish (Latin America) | left to right | needed |
| pt-BR | Portuguese (Brazil) | left to right | needed |
| it | Italian | left to right | needed |
| ru | Russian | left to right | needed; plural forms (one, few, many) in particular |
| tr | Turkish | left to right | needed |
| id | Indonesian | left to right | needed |
| hi | Hindi | left to right | needed; technical terms are often kept in English |
| zh-Hans | Simplified Chinese | left to right | needed |
| ja | Japanese | left to right | needed |
| ko | Korean | left to right | needed; particles after placeholders such as 을(를) |
| ar | Arabic | right to left | needed; plural forms and the right-to-left layout |
| he | Hebrew | right to left | needed; the right-to-left layout |

Things to look at first: the emergency and low power texts (`emergency.*`, `local.*`,
`lowpower.*`), the hive privacy notices (`chat.hiveReadByOthers`, `install.hiveNotice`,
`install.telemetryNotice`, `install.localNotice`), and anything with a plural.

## How to fix or add a translation

- Edit `lib/i18n/locales/<code>.json`. Keep every `{name}` and `%s` exactly as in English.
- Plurals use the ICU form: `{count, plural, one {# map} other {# maps}}`. Use the plural
  categories of your language (`zero`, `one`, `two`, `few`, `many`, `other`); `other` is
  required.
- Product names stay as they are: OpenCores, Core, Hive, Pages, Tasks, Skills, Buzz (the
  glossary note `_glossary` at the top of each file says how each language treats them).
- A new language: add it to `lib/i18n/languages.ts` (code, own name, English name,
  direction) and create the file; the check lists every key that is still missing.
- Run `npm run check:i18n`.

## Not translated

- Server error messages are translated (keys `error.*`, see `lib/server/errors.ts`), but
  values inside them stay in English: setting names, messages passed on from the model server,
  the map tool or the learning engine. The OpenAI-compatible API (`/api/v1`) answers in English.
- The installer translates its messages (keys `install.*`) once Node.js is available. Before
  that (no Node.js yet, or a very old one) it prints them in English. The command's usage lines
  for a wrong argument and the example command lines it prints are in English.
- The `error.*`, `install.*` and `builtin.*` keys added on 16 Nov 2026 were translated by an AI
  agent in all 14 languages without native-speaker review; review them with the rest.
- Map labels follow the interface language only for languages written in the Latin
  alphabet (en, de, fr, es, pt, it, tr, id); the others show local names. Whether the
  bundled map fonts can draw labels in the other scripts has not been checked.
