import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { Provider } from 'react-redux';
import { createStore } from 'redux';

import SymbolOutput from './SymbolOutput';

const symbols = [
  { label: 'I', image: '/symbols/i.svg' },
  { label: 'want', image: '/symbols/want.svg' },
  { label: 'drink', image: '/symbols/drink.svg' }
];

// jsdom does not implement scrollIntoView; record which element it ran on.
let scrolledInto;
beforeEach(() => {
  scrolledInto = [];
  Element.prototype.scrollIntoView = function () {
    scrolledInto.push(this);
  };
});
afterEach(() => {
  delete Element.prototype.scrollIntoView;
});

function SymbolOutputInApp({ store, ...props }) {
  return (
    <Provider store={store}>
      <IntlProvider locale="en">
        <SymbolOutput
          symbols={symbols}
          phrase="I want drink"
          navigationSettings={{}}
          isLiveMode={false}
          onBackspaceClick={rs.fn()}
          onClearClick={rs.fn()}
          onCopyClick={rs.fn()}
          onRemoveClick={() => () => {}}
          onSwitchLiveMode={rs.fn()}
          onWriteSymbol={() => () => {}}
          {...props}
        />
      </IntlProvider>
    </Provider>
  );
}

function renderSymbolOutput(props) {
  // PremiumFeature (around the share dialog actions) is a Redux container; a
  // user in a free country with fresh subscription data may copy.
  const store = createStore(() => ({
    app: { userData: {} },
    subscription: { isInFreeCountry: true, lastUpdated: Date.now() }
  }));
  const { rerender } = render(<SymbolOutputInApp store={store} {...props} />);
  return {
    rerender: (nextProps) =>
      rerender(<SymbolOutputInApp store={store} {...props} {...nextProps} />)
  };
}

// The per-symbol remove buttons only hold an icon and have no accessible name.
// If they ever get one, update both remove-button tests, or the "hidden by
// default" one will pass vacuously.
const removeButtons = () => screen.queryAllByRole('button', { name: '' });

describe('SymbolOutput', () => {
  it('shows each symbol label and image in sentence order', () => {
    renderSymbolOutput();

    const [i, want, drink] = ['I', 'want', 'drink'].map((label) =>
      screen.getByText(label)
    );
    expect(i.compareDocumentPosition(want)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(want.compareDocumentPosition(drink)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    // Symbol images are decorative (alt="").
    expect(
      screen.getAllByAltText('').map((img) => img.getAttribute('src'))
    ).toEqual(['/symbols/i.svg', '/symbols/want.svg', '/symbols/drink.svg']);
  });

  it('calls onBackspaceClick from the backspace button', async () => {
    const user = userEvent.setup();
    const onBackspaceClick = rs.fn();
    renderSymbolOutput({ onBackspaceClick });

    await user.click(screen.getByRole('button', { name: 'Backspace' }));

    expect(onBackspaceClick).toHaveBeenCalledTimes(1);
  });

  it('calls onClearClick from the clear button', async () => {
    const user = userEvent.setup();
    const onClearClick = rs.fn();
    renderSymbolOutput({ onClearClick });

    await user.click(screen.getByRole('button', { name: 'Clear' }));

    expect(onClearClick).toHaveBeenCalledTimes(1);
  });

  it.each([
    [true, 'Output__button__lg'],
    [false, 'Output__button__sm']
  ])(
    'sizes the Clear and Backspace buttons when increaseOutputButtons is %s',
    (increaseOutputButtons, sizeClass) => {
      renderSymbolOutput({ increaseOutputButtons });

      expect(screen.getByRole('button', { name: 'Clear' })).toHaveClass(
        sizeClass
      );
      expect(screen.getByRole('button', { name: 'Backspace' })).toHaveClass(
        sizeClass
      );
    }
  );

  it('hides the clear and share buttons while the sentence is empty', () => {
    renderSymbolOutput({
      symbols: [],
      navigationSettings: { shareShowActive: true }
    });

    expect(
      screen.queryByRole('button', { name: 'Clear' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'share' })
    ).not.toBeInTheDocument();
  });

  it('keeps the per-symbol remove buttons hidden by default', () => {
    renderSymbolOutput();

    expect(removeButtons()).toHaveLength(0);
    expect(
      screen.getByRole('button', { name: 'Backspace' })
    ).toBeInTheDocument();
  });

  it('removes the clicked symbol, replacing backspace, when remove mode is on', async () => {
    const user = userEvent.setup();
    const onRemove = rs.fn();
    renderSymbolOutput({
      navigationSettings: { removeOutputActive: true },
      onRemoveClick: (index) => () => onRemove(index)
    });

    expect(
      screen.queryByRole('button', { name: 'Backspace' })
    ).not.toBeInTheDocument();
    expect(removeButtons()).toHaveLength(3);

    await user.click(removeButtons()[1]);

    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith(1);
  });

  it('only offers sharing when enabled in the navigation settings', () => {
    renderSymbolOutput();

    expect(
      screen.queryByRole('button', { name: 'share' })
    ).not.toBeInTheDocument();
  });

  it('opens and closes the share dialog', async () => {
    const user = userEvent.setup();
    renderSymbolOutput({ navigationSettings: { shareShowActive: true } });

    await user.click(screen.getByRole('button', { name: 'share' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Share or copy your Phrase');

    await user.click(screen.getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it('copies the phrase from the share dialog', async () => {
    const user = userEvent.setup();
    const onCopyClick = rs.fn();
    renderSymbolOutput({
      navigationSettings: { shareShowActive: true },
      onCopyClick
    });

    await user.click(screen.getByRole('button', { name: 'share' }));
    await user.click(screen.getByRole('button', { name: 'Copy phrase' }));

    expect(onCopyClick).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])(
    'shows the live mode switch, reflecting isLiveMode %s and toggling it',
    async (isLiveMode) => {
      const user = userEvent.setup();
      const onSwitchLiveMode = rs.fn();
      renderSymbolOutput({
        navigationSettings: { liveMode: true },
        isLiveMode,
        onSwitchLiveMode
      });

      const live = screen.getByRole('checkbox', { name: 'LIVE' });
      expect(live.checked).toBe(isLiveMode);

      await user.click(live);

      expect(onSwitchLiveMode).toHaveBeenCalledTimes(1);
    }
  );

  it('has no live mode switch unless enabled in the navigation settings', () => {
    renderSymbolOutput();

    expect(
      screen.queryByRole('checkbox', { name: 'LIVE' })
    ).not.toBeInTheDocument();
  });

  it('lets the user write into a live symbol', async () => {
    const user = userEvent.setup();
    const onWrite = rs.fn();
    renderSymbolOutput({
      symbols: [symbols[0], { label: 'hel', type: 'live' }],
      onWriteSymbol: (index) => (event) => onWrite(index, event.target.value)
    });

    const input = screen.getByPlaceholderText('Write and say');
    expect(input).toHaveValue('hel');

    await user.type(input, 'l');

    expect(onWrite).toHaveBeenCalledWith(1, 'hell');
  });

  it('passes clicks, key presses and tab order to the sentence bar', async () => {
    const user = userEvent.setup();
    const onClick = rs.fn();
    const onKeyDown = rs.fn();
    renderSymbolOutput({ onClick, onKeyDown, tabIndex: 0 });

    await user.tab();
    expect(document.activeElement).toHaveTextContent('Iwantdrink');
    await user.keyboard('{Enter}');
    expect(onKeyDown).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'Enter' })
    );

    await user.click(screen.getByText('want'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('scrolls the last symbol into view on mount and when symbols are added', () => {
    const { rerender } = renderSymbolOutput({ symbols: symbols.slice(0, 2) });

    expect(scrolledInto).toHaveLength(1);
    expect(scrolledInto[0]).toHaveTextContent('want');

    rerender({ symbols });

    expect(scrolledInto).toHaveLength(2);
    expect(scrolledInto[1]).toHaveTextContent('drink');
  });

  it('does not scroll when a symbol is removed', () => {
    const { rerender } = renderSymbolOutput();
    scrolledInto = [];

    rerender({ symbols: symbols.slice(0, 2) });

    expect(scrolledInto).toHaveLength(0);
  });

  describe('screen reader announcements', () => {
    // Cboard does not speak the tiles itself in this mode.
    const renderQuiet = (props) =>
      renderSymbolOutput({
        navigationSettings: { quietBuilderMode: true },
        ...props
      });

    it('leaves the added symbol to Cboard when it speaks the tiles itself', async () => {
      const { rerender } = renderSymbolOutput({ symbols: symbols.slice(0, 2) });

      rerender({ symbols });

      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it('announces a spelling key, which Cboard never speaks', async () => {
      const { rerender } = renderSymbolOutput({ symbols: [symbols[1]] });

      rerender({ symbols: [symbols[1], { label: 'A', action: '+a' }] });

      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(/^A$/)
      );
    });

    it('announces only the spelling keys Cboard gives no sound for', async () => {
      const { rerender } = renderSymbolOutput({ symbols: [symbols[1]] });

      rerender({
        symbols: [
          symbols[1],
          { label: 'N', action: '+n' },
          { label: 'O', action: '+o' },
          { label: 'yes' },
          { label: 'B', action: '+b', sound: '/sounds/b.mp3' }
        ]
      });

      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(/^N O$/)
      );
    });

    it('stays silent about the sentence already there on mount', async () => {
      renderQuiet();

      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it('announces only the symbol that was added', async () => {
      const { rerender } = renderQuiet({ symbols: symbols.slice(0, 2) });

      rerender({ symbols });

      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(/^drink$/)
      );
    });

    it('announces the same symbol again when it is repeated', async () => {
      const { rerender } = renderQuiet({ symbols: [symbols[1]] });
      const status = screen.getByRole('status');
      rerender({ symbols: [symbols[1], symbols[0]] });
      await waitFor(() => expect(status).toHaveTextContent(/^I$/));

      rerender({ symbols: [symbols[1], symbols[0], symbols[0]] });

      // Screen readers only speak a change, so the text has to go and come back.
      expect(status).toBeEmptyDOMElement();
      await waitFor(() => expect(status).toHaveTextContent(/^I$/));
    });

    it('leaves out the empty live symbol added after each one in live mode', async () => {
      const { rerender } = renderQuiet({
        symbols: [symbols[1]],
        isLiveMode: true
      });

      rerender({
        symbols: [symbols[1], symbols[0], { label: '', type: 'live' }]
      });

      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(/^I$/)
      );
    });

    it('announces every symbol when several are added in quick succession', async () => {
      const { rerender } = renderQuiet({ symbols: [symbols[1]] });
      const first = { label: 'not' };

      rerender({ symbols: [symbols[1], first] });
      rerender({ symbols: [symbols[1], first, { label: 'now' }] });

      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(/^not now$/)
      );
    });

    it('forgets a symbol removed before it was announced', async () => {
      const { rerender } = renderQuiet({ symbols: [symbols[1]] });

      rerender({ symbols: [symbols[1], { label: 'not' }] });
      rerender({ symbols: [symbols[1]] });
      rerender({ symbols: [symbols[1], { label: 'now' }] });

      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(/^now$/)
      );
    });

    it('still announces the symbol left when the one after it is removed right away', async () => {
      const { rerender } = renderQuiet({ symbols: [symbols[1]] });

      // Output.container copies every symbol each time the output changes.
      rerender({ symbols: [{ ...symbols[1] }, { label: 'not' }] });
      rerender({
        symbols: [{ ...symbols[1] }, { label: 'not' }, { label: 'now' }]
      });
      rerender({ symbols: [{ ...symbols[1] }, { label: 'not' }] });

      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(/^not$/)
      );
    });

    it('does not repeat an announced symbol when the one after it is removed right away', async () => {
      const { rerender } = renderQuiet({ symbols: [symbols[1]] });
      const status = screen.getByRole('status');
      rerender({ symbols: [{ ...symbols[1] }, { label: 'not' }] });
      await waitFor(() => expect(status).toHaveTextContent(/^not$/));

      rerender({
        symbols: [{ ...symbols[1] }, { label: 'not' }, { label: 'now' }]
      });
      rerender({ symbols: [{ ...symbols[1] }, { label: 'not' }] });

      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(status).toBeEmptyDOMElement();
    });

    it('drops the announcement when a symbol is removed', async () => {
      const { rerender } = renderQuiet({ symbols: symbols.slice(0, 2) });
      rerender({ symbols });
      const status = screen.getByRole('status');
      await waitFor(() => expect(status).toHaveTextContent(/^drink$/));

      rerender({ symbols: symbols.slice(0, 2) });

      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(status).toBeEmptyDOMElement();
    });
  });
});
