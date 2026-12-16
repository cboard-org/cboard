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

function renderOutput(props) {
  const callbacks = {
    speak: jest.fn(),
    cancelSpeech: jest.fn(),
    changeOutput: jest.fn(),
    clickOutput: jest.fn()
  };
  // PremiumFeature inside the share dialog is a Redux container.
  const store = createStore(() => ({
    app: { userData: {} },
    subscription: { isInFreeCountry: true, lastUpdated: Date.now() }
  }));
  render(
    <Provider store={store}>
      <IntlProvider locale="en">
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

  it('repeats the last symbol on Ctrl+Y', () => {
    const { speak } = renderOutput();

    fireEvent.keyDown(document, { ctrlKey: true, keyCode: 89 });

    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith('want', expect.any(Function));
  });

  it('skips a trailing live symbol when repeating the last symbol on Ctrl+Y', () => {
    const { speak } = renderOutput({
      output: [i, want, { id: 'live-1', label: 'typed', type: 'live' }]
    });

    fireEvent.keyDown(document, { ctrlKey: true, keyCode: 89 });

    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith('want', expect.any(Function));
  });
});
