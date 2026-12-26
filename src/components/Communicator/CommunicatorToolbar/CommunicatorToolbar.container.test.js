import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { createStore } from 'redux';

import CommunicatorToolbar, {
  mapStateToProps
} from './CommunicatorToolbar.container';

rs.mock('./SyncButton', () => () => null);
rs.mock('./DefaultBoardSelector', () => () => null);
rs.mock('../CommunicatorDialog', () => ({ initialSection, onClose }) => (
  <button onClick={onClose}>dialog on {initialSection}</button>
));

const createState = ({ boards, communicatorBoards }) => ({
  board: {
    boards,
    syncMeta: {},
    activeBoardId: 'b1'
  },
  communicator: {
    activeCommunicatorId: 'comm-1',
    communicators: [
      { id: 'comm-1', boards: communicatorBoards, rootBoard: 'b1' }
    ]
  },
  app: {
    userData: null,
    displaySettings: { darkThemeActive: false }
  }
});

describe('CommunicatorToolbar.container mapStateToProps', () => {
  it('passes boards in communicator order', () => {
    const state = createState({
      boards: [{ id: 'b1' }, { id: 'b2' }, { id: 'b3' }],
      communicatorBoards: ['b3', 'b1', 'b2']
    });

    const props = mapStateToProps(state, {});

    expect(props.boards.map((b) => b.id)).toEqual(['b3', 'b1', 'b2']);
  });
});

describe('CommunicatorToolbar.container dialog', () => {
  it('opens the dialog on Quick access or My Boards, depending on the button', async () => {
    const user = userEvent.setup();
    const state = createState({ boards: [], communicatorBoards: [] });
    state.app.userData = {};
    render(
      <Provider store={createStore(() => state)}>
        <IntlProvider locale="en">
          <MemoryRouter>
            <CommunicatorToolbar />
          </MemoryRouter>
        </IntlProvider>
      </Provider>
    );

    await user.click(screen.getByRole('button', { name: 'Boards' }));
    await user.click(
      screen.getByRole('menuitem', { name: 'Edit Quick access' })
    );
    await user.click(screen.getByText('dialog on myCommunicator'));
    expect(screen.queryByText(/^dialog on/)).not.toBeInTheDocument();

    await waitFor(() =>
      expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    );
    await user.click(screen.getByRole('button', { name: 'Build' }));
    expect(screen.getByText('dialog on myBoards')).toBeInTheDocument();
  });
});
