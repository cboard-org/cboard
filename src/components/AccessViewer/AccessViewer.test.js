import React from 'react';
import { Provider } from 'react-redux';
import { IntlProvider } from 'react-intl';
import { MemoryRouter, Route } from 'react-router-dom';
import { applyMiddleware, createStore } from 'redux';
import thunk from 'redux-thunk';
import { DndProvider } from 'react-dnd';
import { TouchBackend } from 'react-dnd-touch-backend';
import { render, screen } from '@testing-library/react';

import AccessViewer from './AccessViewer';
import { getAccessBoard } from '../../api/accessApi';

rs.mock('../../api/accessApi', () => ({ getAccessBoard: rs.fn() }));
rs.mock('../Board/Output', () => ({ __esModule: true, default: () => null }));

const state = {
  app: {
    userData: {},
    displaySettings: { uiSize: 'Standard', labelPosition: 'Below' },
    navigationSettings: {}
  },
  board: { output: [], isLiveMode: false },
  scanner: { active: false, delay: 2000, strategy: 'automatic' }
};

const renderViewer = (board) => {
  getAccessBoard.mockResolvedValue({
    client: null,
    rootBoardId: 'root',
    boards: [
      {
        id: 'root',
        name: 'Community',
        isFixed: true,
        grid: { rows: 1, columns: 2, order: [['own', 'builtIn']] },
        tiles: [
          { id: 'own', label: 'advocacy' },
          { id: 'builtIn', labelKey: 'symbol.yes' }
        ],
        ...board
      }
    ]
  });

  render(
    <Provider store={createStore(() => state, applyMiddleware(thunk))}>
      <IntlProvider locale="es" messages={{ 'symbol.yes': 'sí' }}>
        <DndProvider backend={TouchBackend}>
          <MemoryRouter initialEntries={['/access/demo/CIL']}>
            <Route path="/access/:slug/:code" component={AccessViewer} />
          </MemoryRouter>
        </DndProvider>
      </IntlProvider>
    </Provider>
  );
};

describe('AccessViewer language', () => {
  beforeEach(() => {
    window.matchMedia = () => ({
      matches: false,
      addListener: () => {},
      removeListener: () => {}
    });
  });

  it.each([true, false])(
    'marks the text of the board with its own language (isFixed: %s)',
    async (isFixed) => {
      renderViewer({ locale: 'en-US', isFixed });

      expect(
        await screen.findByRole('button', { name: 'advocacy' })
      ).toHaveAttribute('lang', 'en-US');
      expect(screen.getByText('Community')).toHaveAttribute('lang', 'en-US');
    }
  );

  it('leaves labels translated by the app in the app language', async () => {
    renderViewer({ locale: 'en-US' });

    expect(
      await screen.findByRole('button', { name: 'sí' })
    ).not.toHaveAttribute('lang');
  });

  it('sets no language when the board has none', async () => {
    renderViewer({});

    expect(
      await screen.findByRole('button', { name: 'advocacy' })
    ).not.toHaveAttribute('lang');
  });
});
