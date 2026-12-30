import {
  dataURLtoBlob,
  isDataURL,
  isLocalFileURL,
  resolveTileLabel
} from './helpers';
import picSeePal from './api/defaultBoards/picSeePal/boards.json';
import englishMessages from './translations/en-US.json';
import albanianMessages from './translations/sq-AL.json';

describe('isDataURL', () => {
  it('returns true for data URLs', () => {
    expect(isDataURL('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isDataURL('data:text/plain;charset=utf-8;base64,dGVzdA==')).toBe(
      true
    );
  });

  it('returns false for non-data URLs', () => {
    expect(isDataURL('https://example.com/image.png')).toBe(false);
    expect(isDataURL('http://example.com/image.png')).toBe(false);
    expect(isDataURL('file:///storage/img.png')).toBe(false);
    expect(isDataURL('cdvfile://localhost/persistent/img.png')).toBe(false);
    expect(isDataURL('iVBORw0KGgo=')).toBe(false);
  });

  it('returns false for non-strings', () => {
    expect(isDataURL(null)).toBe(false);
    expect(isDataURL(undefined)).toBe(false);
    expect(isDataURL(123)).toBe(false);
    expect(isDataURL({})).toBe(false);
  });
});

describe('isLocalFileURL', () => {
  it('returns true for file and cdvfile URLs', () => {
    expect(isLocalFileURL('file:///storage/emulated/0/img.png')).toBe(true);
    expect(isLocalFileURL('cdvfile://localhost/persistent/img.png')).toBe(true);
    expect(isLocalFileURL('FILE:///storage/img.png')).toBe(true);
  });

  it('returns false for non-local URLs', () => {
    expect(isLocalFileURL('https://example.com/image.png')).toBe(false);
    expect(isLocalFileURL('http://example.com/image.png')).toBe(false);
    expect(isLocalFileURL('data:image/png;base64,iVBORw0KGgo=')).toBe(false);
  });

  it('returns false for non-strings', () => {
    expect(isLocalFileURL(null)).toBe(false);
    expect(isLocalFileURL(undefined)).toBe(false);
    expect(isLocalFileURL(123)).toBe(false);
  });
});

describe('dataURLtoBlob', () => {
  it('keeps the MIME type and size', () => {
    const dataUrl = 'data:text/plain;charset=utf-8;base64,dGVzdGluZw==';
    const blob = dataURLtoBlob(dataUrl);
    expect(blob.type).toBe('text/plain');
    expect(blob.size).toBe(7);
  });
});

describe('resolveTileLabel', () => {
  const key = 'symbol.pronouns.I';

  const createIntl = (messages) => ({
    messages,
    formatMessage: rs.fn(({ id }) => messages[id])
  });

  it('preserves custom labels and uses existing localized messages', () => {
    const intl = createIntl({ [key]: 'Unë' });
    expect(resolveTileLabel({ labelKey: key, label: 'Custom' }, intl)).toBe(
      'Custom'
    );
    expect(intl.formatMessage).not.toHaveBeenCalled();
    expect(resolveTileLabel({ labelKey: key }, intl)).toBe('Unë');
    expect(intl.formatMessage).toHaveBeenCalledWith({ id: key });
  });

  it.each([{}, { [key]: '' }, { [key]: '  ' }])(
    'falls back to the English label for an unavailable translation',
    (messages) => {
      const intl = createIntl(messages);
      expect(resolveTileLabel({ labelKey: key }, intl)).toBe(
        englishMessages[key]
      );
      expect(intl.formatMessage).not.toHaveBeenCalled();
    }
  );

  it('keeps intentionally empty tiles and unknown keys blank', () => {
    const intl = createIntl({});
    expect(resolveTileLabel(null, intl)).toBe('');
    expect(resolveTileLabel({ label: '', labelKey: '' }, intl)).toBe('');
    expect(resolveTileLabel({ labelKey: 'unknown.key' }, intl)).toBe('');
    expect(resolveTileLabel({ labelKey: 'toString' }, intl)).toBe('');
    expect(intl.formatMessage).not.toHaveBeenCalled();
  });

  it('resolves every keyed PicSeePal tile in Albanian and English', () => {
    const tiles = picSeePal
      .flatMap((board) => board.tiles)
      .filter((tile) => tile.labelKey && !tile.label);
    const albanian = createIntl(albanianMessages);
    const english = createIntl(englishMessages);

    for (const tile of tiles) {
      const key = tile.labelKey;
      expect(resolveTileLabel(tile, albanian)).toBe(
        albanianMessages[key] || englishMessages[key]
      );
      expect(resolveTileLabel(tile, english)).toBe(englishMessages[key]);
      expect(englishMessages[key]).toBeTruthy();
    }
  });
});
