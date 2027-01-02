# Add a language

Want Cboard in your language? It takes a few small code changes and a translation file from Crowdin. We'll use Estonian (`et-EE`) as the example.

The language must already exist in the [Crowdin project](https://crowdin.com/project/cboard). If it doesn't, ask in [issue #89](https://github.com/cboard-org/cboard/issues/89).

Adding a second region, like `es-MX` when `es-ES` is already there? Skip steps 2 and 3: regions share the same label and locale data.

## 1. Register the language

Add the language and region code to `APP_LANGS` in `src/components/App/App.constants.js`:

```js
'et-EE',
```

## 2. Import its locale data

In `src/i18n.js`, import the locale data using the two-letter code, then add it to the `addLocaleData` list:

```js
import etLocaleData from 'react-intl/locale-data/et';

addLocaleData([
  // ...
  ...etLocaleData
]);
```

If react-intl has no file for the language, add an entry that borrows from a language with the same plural rules, as Sundanese (`su`) does.

## 3. Add its label

In `src/components/Settings/Language/Language.messages.js`, add the English name. The key must be the two-letter code, not `et-EE`:

```js
et: {
  id: 'cboard.components.Settings.Language.estonian',
  defaultMessage: 'Estonian'
},
```

Add the same ID and text to `src/translations/src/cboard.json`:

```json
"cboard.components.Settings.Language.estonian": "Estonian",
```

## 4. Pull the translations

The app needs a `src/translations/et-EE.json` file, which comes from Crowdin:

```bash
CROWDIN_PERSONAL_TOKEN={token} npm run translations:pull
```

The command updates every language, so commit only the new file. If the file has a different name than you expected, Crowdin uses another code for the language. Add it to the `custom` list in `scripts/crowdin-fetch-latest.js`, which renames such files.

**No token?** That's normal: most contributors don't have one. Open your pull request without the file and ask for the translations there. The language tests will fail until a maintainer adds them.

## 5. Check special cases

- **Right-to-left:** add the two-letter code to `getDir` in `src/providers/LanguageProvider/LanguageProvider.reducer.js`.
- **Non-Latin script:** export a board to PDF and check that the text shows. If it's missing, add a font in `Export.constants.js` and `Export.helpers.js`, both in `src/components/Settings/Export/`.

## 6. Test it

```bash
npm run i18n:check
npm test -- src/__test__/i18n
```

Then run the app and choose the language in Settings. It's listed only if your device or browser has a text-to-speech voice for it.

Stuck? Ask on [Discord](https://discord.gg/TEH8uxh).
