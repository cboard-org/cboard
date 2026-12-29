import { SymbolSearch } from './SymbolSearch.component';

function createSearch(labels, autoFill = '') {
  const search = new SymbolSearch({
    ...SymbolSearch.defaultProps,
    intl: { formatMessage: ({ id }) => labels[id] },
    autoFill,
    onChange: rs.fn().mockResolvedValue(),
    onClose: rs.fn()
  });
  search.setState = rs.fn();
  search.symbols = search.translateSymbols(
    Object.keys(labels).map((id) => ({ id, src: `/${id}.svg` }))
  );
  return search;
}

describe('Mulberry symbol search', () => {
  it.each(['מים', 'מַים', 'מַיִם'])(
    'finds the original label for %s',
    (query) => {
      const search = createSearch({ water: 'מַיִם' });
      expect(search.getMulberrySuggestions(query)).toMatchObject([
        { translatedId: 'מַיִם' }
      ]);
    }
  );

  it('keeps distinct readings and sends the selected label to the editor', async () => {
    const search = createSearch({ salt: 'מֶלַח', sailor: 'מַלָּח' });
    const results = search.getMulberrySuggestions('מלח');
    expect(results.map((result) => result.translatedId)).toEqual([
      'מֶלַח',
      'מַלָּח'
    ]);
    await search.handleSuggestionSelected(null, { suggestion: results[1] });
    expect(search.props.onChange).toHaveBeenCalledWith(
      expect.objectContaining({ image: '/sailor.svg', label: 'מַלָּח' })
    );
  });

  it('keeps a user-entered label when selecting artwork', async () => {
    const search = createSearch({ water: 'מַיִם' }, 'מים קרים');
    const [suggestion] = search.getMulberrySuggestions('מים');
    await search.handleSuggestionSelected(null, { suggestion });
    expect(search.props.onChange).toHaveBeenCalledWith(
      expect.objectContaining({ label: 'מים קרים' })
    );
  });

  it('preserves punctuation, accents and case when matching word prefixes', () => {
    const search = createSearch({ cafe: 'Café בֵּית־סֵפֶר' });
    for (const query of [' CAFÉ ', 'Cafe\u0301', 'בית־ס']) {
      expect(search.getMulberrySuggestions(query)).toMatchObject([
        { translatedId: 'Café בֵּית־סֵפֶר' }
      ]);
    }
    expect(search.getMulberrySuggestions('cafe')).toEqual([]);
  });

  it('allows browsing with an empty query but ignores standalone niqqud', () => {
    const search = createSearch({ water: 'מַיִם' });
    expect(search.getMulberrySuggestions('')).toHaveLength(1);
    expect(search.getMulberrySuggestions('\u05B7')).toEqual([]);
  });
});
