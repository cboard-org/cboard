import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { injectIntl, IntlProvider } from 'react-intl';
import { Provider } from 'react-redux';
import { createStore } from 'redux';

import { OutputContainer } from './Output.container';

const Output = injectIntl(OutputContainer);

const i = { id: 't1', label: 'I' };
const want = { id: 't2', label: 'want' };

// jsdom does not implement scrollIntoView, which SymbolOutput calls on mount.
beforeEach(() => {
  Element.prototype.scrollIntoView = () => {};
});
afterEach(() => {
  delete Element.prototype.scrollIntoView;
});

function renderOutput(props, messages) {
  const callbacks = {
    speak: rs.fn(),
    cancelSpeech: rs.fn(),
    changeOutput: rs.fn(),
    clickOutput: rs.fn()
  };
  // PremiumFeature inside the share dialog is a Redux container.
  const store = createStore(() => ({
    app: { userData: {} },
    subscription: { isInFreeCountry: true, lastUpdated: Date.now() }
  }));
  render(
    <Provider store={store}>
      <IntlProvider locale="en" messages={messages}>
        <Output
          output={[i, want]}
          navigationSettings={{}}
          isLiveMode={false}
          {...callbacks}
          {...props}
        />
      </IntlProvider>
    </Provider>
  );
  return callbacks;
}

// The container pads the sentence it speaks with leading spaces.
const spoken = (speak) => speak.mock.calls.map(([text]) => text.trim());

describe('OutputContainer', () => {
  it('speaks the whole sentence when the bar is clicked', async () => {
    const user = userEvent.setup();
    const { speak } = renderOutput();

    await user.click(screen.getByText('want'));

    expect(spoken(speak)).toEqual(['I want']);
  });

  it('speaks a vocalization instead of the label', async () => {
    const user = userEvent.setup();
    const { speak } = renderOutput({
      output: [{ id: 't3', label: 'hi', vocalization: 'hello there' }]
    });

    await user.click(screen.getByText('hi'));

    expect(spoken(speak)).toEqual(['hello there']);
  });

  it('removes the last symbol on Backspace', async () => {
    const user = userEvent.setup();
    const { changeOutput, cancelSpeech } = renderOutput();

    await user.click(screen.getByRole('button', { name: 'Backspace' }));

    expect(changeOutput).toHaveBeenCalledTimes(1);
    expect(changeOutput).toHaveBeenCalledWith([i]);
    expect(cancelSpeech).toHaveBeenCalledTimes(1);
  });

  it('empties the bar on Clear', async () => {
    const user = userEvent.setup();
    const { changeOutput } = renderOutput();

    await user.click(screen.getByRole('button', { name: 'Clear' }));

    expect(changeOutput).toHaveBeenCalledTimes(1);
    expect(changeOutput).toHaveBeenCalledWith([]);
  });

  const repeatShortcuts = [
    ['Ctrl+Y', { keyCode: 89 }],
    ['Ctrl+Shift+Z', { keyCode: 90, shiftKey: true }]
  ];

  it.each(repeatShortcuts)(
    'keeps the original tile label on %s when the output bar is hidden',
    (_, shortcut) => {
      const tile = { id: 't3', label: 'sure', labelKey: 'cboard.symbol.yes' };
      const { speak } = renderOutput(
        { output: [tile], hideOutputActive: true },
        { 'cboard.symbol.yes': 'yes' }
      );

      fireEvent.keyDown(document, { ctrlKey: true, ...shortcut });

      expect(spoken(speak)).toEqual(['sure']);
    }
  );

  describe('a phrase saved before a label correction', () => {
    const saved = { id: 't3', label: 'USA', labelKey: 'symbol.pronouns.us' };
    const labels = { 'symbol.pronouns.us': 'us' };

    it.each(repeatShortcuts)(
      'repeats the displayed word on %s',
      (_, shortcut) => {
        const { speak } = renderOutput({ output: [saved] }, labels);
        expect(screen.getByText('us')).toBeInTheDocument();

        fireEvent.keyDown(document, { ctrlKey: true, ...shortcut });

        expect(spoken(speak)).toEqual(['us']);
      }
    );

    it('copies the displayed phrase without changing the saved word', async () => {
      const user = userEvent.setup();
      const call = { id: 't4', label: 'call' };
      renderOutput(
        {
          output: [call, saved],
          navigationSettings: { shareShowActive: true },
          showNotification: rs.fn()
        },
        labels
      );
      expect(screen.getByText('us')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'share' }));
      await user.click(await screen.findByText('Copy phrase'));

      expect(await navigator.clipboard.readText()).toBe('call us');
      expect(saved.label).toBe('USA');
    });
  });

  it('repeats the last symbol on Ctrl+Y', () => {
    const { speak } = renderOutput();

    fireEvent.keyDown(document, { ctrlKey: true, keyCode: 89 });

    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith('want', expect.any(Function));
  });

  it('repeats the last symbol without Array.prototype.findLast (Chromium 93)', () => {
    const findLastProp = 'findLast';
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      Array.prototype,
      findLastProp
    );
    delete Array.prototype[findLastProp];
    try {
      const { speak } = renderOutput({
        output: [i, want, { id: 't3', label: 'typing', type: 'live' }]
      });

      fireEvent.keyDown(document, {
        ctrlKey: true,
        shiftKey: true,
        keyCode: 90
      });

      expect(speak).toHaveBeenCalledTimes(1);
      expect(speak).toHaveBeenCalledWith('want', expect.any(Function));
    } finally {
      if (originalDescriptor) {
        // eslint-disable-next-line no-extend-native
        Object.defineProperty(
          Array.prototype,
          findLastProp,
          originalDescriptor
        );
      }
    }
  });
});
