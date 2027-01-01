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

function renderOutput(props, locale = 'en') {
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
      <IntlProvider locale={locale}>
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

  it.each([
    ['ar', 'الأَرُزّ', 'و', 'جَزَر', 'الأَرُزّ وجَزَر'],
    ['he', 'אוֹרֶז', 'וְ', 'גֶּזֶר', 'אוֹרֶז וְגֶּזֶר'],
    ['ar', 'الأَرُزّ', 'و', 'carrot', 'الأَرُزّ و carrot'],
    ['he', 'אוֹרֶז', 'וְ', 'carrot', 'אוֹרֶז וְ carrot'],
    ['fa', 'برنج', 'و', 'هویج', 'برنج و هویج']
  ])(
    'speaks the %s tiles "%s", "%s", "%s" with the correct spacing',
    async (locale, rice, and, carrot, expected) => {
      const user = userEvent.setup();
      const output = [
        { id: 't1', label: rice },
        { id: 't2', labelKey: 'cboard.symbol.and', label: and },
        { id: 't3', label: carrot }
      ];
      const { speak } = renderOutput({ output }, locale);

      await user.click(screen.getByText(rice));

      expect(spoken(speak)).toEqual([expected]);
    }
  );

  it.each([
    ['ar', 'و', 'جَزَر', 'و وجَزَر'],
    ['he', 'וְ', 'גֶּזֶר', 'וְ וְגֶּזֶר']
  ])(
    'keeps repeated "and" tiles separate in %s',
    async (locale, label, word, expected) => {
      const user = userEvent.setup();
      const and = { id: 't1', labelKey: 'cboard.symbol.and', label };
      const output = [and, and, { id: 't2', label: word }];
      const { speak } = renderOutput({ output }, locale);

      await user.click(screen.getByText(word));

      expect(spoken(speak)).toEqual([expected]);
    }
  );

  it('keeps an Arabic letter tile and a custom vocalization separate', async () => {
    const user = userEvent.setup();
    const output = [
      { id: 't1', label: 'و' },
      { id: 't2', label: 'جَزَر' },
      {
        id: 't3',
        labelKey: 'cboard.symbol.and',
        label: 'و',
        vocalization: 'واو'
      },
      { id: 't4', label: 'ماء' }
    ];
    const { speak } = renderOutput({ output }, 'ar');

    await user.click(screen.getByText('جَزَر'));

    expect(spoken(speak)).toEqual(['و جَزَر واو ماء']);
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
