import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { Provider } from 'react-redux';
import { createStore } from 'redux';

import PrintBoardButton from './PrintBoardButton.component';
import PrintBoardButtonContainer from './PrintBoardButton.container';

jest.unmock('react-redux');
jest.unmock('react-intl');

jest.mock('./PrintBoardDialog.component', () => (props) => (
  <div>
    <span data-testid="print-loading">{String(props.loading)}</span>
    <button type="button" onClick={props.onPrintCurrentBoard}>
      Confirm Print
    </button>
  </div>
));

const mockPdfExportAdapter = jest.fn();
jest.mock('../../Settings/Export/Export.helpers', () => ({
  pdfExportAdapter: (...args) => mockPdfExportAdapter(...args)
}));

describe('PrintBoardButton', () => {
  it('shows a button named by its label and calls onClick when clicked', async () => {
    const user = userEvent.setup();
    const onClick = jest.fn();
    render(<PrintBoardButton label="Print board" onClick={onClick} />);

    const button = screen.getByRole('button', { name: 'Print board' });
    expect(button).toBeEnabled();

    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is disabled when disabled is set', () => {
    render(
      <PrintBoardButton label="Print board" onClick={jest.fn()} disabled />
    );

    expect(screen.getByRole('button', { name: 'Print board' })).toBeDisabled();
  });

  it('resets loading to false when pdfExportAdapter rejects', async () => {
    const user = userEvent.setup();
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockPdfExportAdapter.mockRejectedValueOnce(new Error('export failed'));

    const store = createStore(() => ({
      board: {
        activeBoardId: 'root',
        boards: [{ id: 'root', tiles: [] }]
      }
    }));

    render(
      <Provider store={store}>
        <IntlProvider locale="en">
          <PrintBoardButtonContainer />
        </IntlProvider>
      </Provider>
    );

    await user.click(screen.getByRole('button', { name: 'Confirm Print' }));

    await waitFor(() => {
      expect(screen.getByTestId('print-loading')).toHaveTextContent('false');
    });
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
