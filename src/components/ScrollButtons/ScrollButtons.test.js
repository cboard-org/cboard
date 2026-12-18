import React from 'react';
import PropTypes from 'prop-types';
import { IntlProvider } from 'react-intl';
import { act, render, screen } from '@testing-library/react';

import ScrollButtons from './ScrollButtons';

// Props shaped like BoardGrid's (board ids are strings).
const boardGridProps = {
  active: true,
  isScroll: true,
  isSaving: false,
  totalRows: 4,
  boardId: 'root',
  isNavigationButtonsOnTheSide: true
};

const renderScrollButtons = (boardContainer, messages) =>
  render(
    <IntlProvider locale="en" messages={messages}>
      <ScrollButtons {...boardGridProps} boardContainer={boardContainer} />
    </IntlProvider>
  );

describe('ScrollButtons', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('renders scroll buttons with localized accessible labels', () => {
    const container = document.createElement('div');
    renderScrollButtons({ current: container });

    expect(
      screen.getByRole('button', { name: 'Scroll up' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Scroll down' })
    ).toBeInTheDocument();
  });

  it('localizes scroll button aria-labels from IntlProvider messages', () => {
    const container = document.createElement('div');
    renderScrollButtons(
      { current: container },
      {
        'cboard.components.ScrollButtons.scrollUp': 'Subir',
        'cboard.components.ScrollButtons.scrollDown': 'Bajar'
      }
    );

    expect(screen.getByRole('button', { name: 'Subir' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bajar' })).toBeInTheDocument();
  });

  it('removes the same scroll listener it added on unmount', () => {
    const container = document.createElement('div');
    const addSpy = jest.spyOn(container, 'addEventListener');
    const removeSpy = jest.spyOn(container, 'removeEventListener');

    const { unmount } = renderScrollButtons({ current: container });

    const added = addSpy.mock.calls.filter(([type]) => type === 'scroll');
    expect(added).toHaveLength(1);

    unmount();

    expect(removeSpy).toHaveBeenCalledWith('scroll', added[0][1]);
  });

  it('clears the pending scroll check on unmount', () => {
    jest.useFakeTimers();
    const container = document.createElement('div');

    const { unmount } = renderScrollButtons({ current: container });
    expect(jest.getTimerCount()).toBe(1);

    unmount();

    expect(jest.getTimerCount()).toBe(0);
  });

  it('accepts string board ids without prop-type warnings', () => {
    // Checked directly: React logs each prop-type failure only once per run.
    // eslint-disable-next-line react/forbid-foreign-prop-types
    const { propTypes } = ScrollButtons;
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    PropTypes.resetWarningCache();

    PropTypes.checkPropTypes(
      propTypes,
      { ...boardGridProps, boardContainer: { current: null } },
      'prop',
      'ScrollButtons'
    );

    expect(propTypes).toBeDefined();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('renders without a board container element', () => {
    expect(() => renderScrollButtons({ current: null })).not.toThrow();
  });

  it('rerenders without a board container after reaching a scroll limit', () => {
    jest.useFakeTimers();
    const container = document.createElement('div');
    container.scrollBy = jest.fn();

    const { rerender } = renderScrollButtons({ current: container });
    // The initial check finds the container at the top.
    act(() => {
      jest.runOnlyPendingTimers();
    });
    expect(container.scrollBy).toHaveBeenCalledWith(0, -5);

    expect(() =>
      rerender(
        <IntlProvider locale="en">
          <ScrollButtons
            {...boardGridProps}
            boardContainer={{ current: null }}
          />
        </IntlProvider>
      )
    ).not.toThrow();
  });
});
