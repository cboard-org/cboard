import React from 'react';
import PropTypes from 'prop-types';
import { IntlProvider } from 'react-intl';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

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

const renderScrollButtons = (boardContainer, props = {}, messages = {}) =>
  render(
    <IntlProvider locale="en" messages={messages}>
      <ScrollButtons
        {...boardGridProps}
        boardContainer={boardContainer}
        {...props}
      />
    </IntlProvider>
  );

function createScrollableContainer({
  scrollTop = 100,
  scrollHeight = 400,
  clientHeight = 100
} = {}) {
  const container = document.createElement('div');
  Object.defineProperty(container, 'scrollHeight', {
    value: scrollHeight,
    configurable: true
  });
  Object.defineProperty(container, 'clientHeight', {
    value: clientHeight,
    configurable: true
  });
  container.scrollTop = scrollTop;
  container.scrollBy = jest.fn();
  return container;
}

function getButtons() {
  return [
    screen.getByRole('button', { name: 'Scroll up' }),
    screen.getByRole('button', { name: 'Scroll down' })
  ];
}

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
      {},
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

  describe('on the sides of the board', () => {
    function flushScrollLimitCheck() {
      act(() => {
        jest.runOnlyPendingTimers();
      });
      jest.useRealTimers();
    }

    it('greys out and disables the scroll-up button at the top', () => {
      jest.useFakeTimers();
      const container = createScrollableContainer({ scrollTop: 0 });
      renderScrollButtons({ current: container });
      flushScrollLimitCheck();

      const [upButton, downButton] = getButtons();
      expect(upButton.parentElement).toHaveClass('disable');
      expect(downButton.parentElement).not.toHaveClass('disable');
      expect(upButton).toBeDisabled();
      expect(downButton).not.toBeDisabled();
    });

    it('greys out and disables the scroll-down button at the bottom', () => {
      jest.useFakeTimers();
      const container = createScrollableContainer({ scrollTop: 300 });
      renderScrollButtons({ current: container });
      flushScrollLimitCheck();

      const [upButton, downButton] = getButtons();
      expect(upButton.parentElement).not.toHaveClass('disable');
      expect(downButton.parentElement).toHaveClass('disable');
      expect(upButton).not.toBeDisabled();
      expect(downButton).toBeDisabled();
    });

    it('greys out and disables both buttons when scrolling is not needed or while saving', () => {
      const container = createScrollableContainer();
      const { rerender } = renderScrollButtons(
        { current: container },
        { isScroll: false }
      );

      let [upButton, downButton] = getButtons();
      expect(upButton.parentElement).toHaveClass('disable');
      expect(downButton.parentElement).toHaveClass('disable');
      expect(upButton).toBeDisabled();
      expect(downButton).toBeDisabled();

      rerender(
        <IntlProvider locale="en">
          <ScrollButtons
            {...boardGridProps}
            boardContainer={{ current: container }}
            isSaving
          />
        </IntlProvider>
      );

      [upButton, downButton] = getButtons();
      expect(upButton.parentElement).toHaveClass('disable');
      expect(downButton.parentElement).toHaveClass('disable');
      expect(upButton).toBeDisabled();
      expect(downButton).toBeDisabled();
    });

    it('skips disabled scroll buttons when tabbing', async () => {
      jest.useFakeTimers();
      const container = createScrollableContainer({ scrollTop: 0 });
      const { rerender } = render(
        <IntlProvider locale="en">
          <>
            <ScrollButtons
              {...boardGridProps}
              boardContainer={{ current: container }}
            />
            <button type="button">After</button>
          </>
        </IntlProvider>
      );
      flushScrollLimitCheck();

      const user = userEvent.setup();
      const [, downButton] = getButtons();
      await user.tab();
      expect(downButton).toHaveFocus();

      rerender(
        <IntlProvider locale="en">
          <>
            <ScrollButtons
              {...boardGridProps}
              boardContainer={{ current: container }}
              isSaving
            />
            <button type="button">After</button>
          </>
        </IntlProvider>
      );

      downButton.blur();
      await user.tab();
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    });

    it('ignores Enter and Space on disabled scroll buttons', async () => {
      jest.useFakeTimers();
      const container = createScrollableContainer({ scrollTop: 0 });
      renderScrollButtons({ current: container }, { isSaving: true });
      flushScrollLimitCheck();
      container.scrollBy.mockClear();

      const user = userEvent.setup();
      const [upButton, downButton] = getButtons();

      upButton.focus();
      await user.keyboard('{Enter}');
      await user.keyboard(' ');
      downButton.focus();
      await user.keyboard('{Enter}');
      await user.keyboard(' ');

      expect(container.scrollBy).not.toHaveBeenCalled();
    });

    it('scrolls with Enter and Space when buttons are enabled', async () => {
      jest.useFakeTimers();
      const container = createScrollableContainer({ scrollTop: 100 });
      renderScrollButtons({ current: container });
      flushScrollLimitCheck();

      const user = userEvent.setup();
      const [upButton, downButton] = getButtons();

      await user.tab();
      expect(upButton).toHaveFocus();
      await user.keyboard('{Enter}');
      expect(container.scrollBy).toHaveBeenCalledWith(0, -100);

      await user.tab();
      expect(downButton).toHaveFocus();
      await user.keyboard(' ');
      expect(container.scrollBy).toHaveBeenCalledWith(0, 100);
    });

    it('does not scroll when saving starts while Space is held', async () => {
      jest.useFakeTimers();
      const container = createScrollableContainer({ scrollTop: 100 });
      const { rerender } = renderScrollButtons({ current: container });
      flushScrollLimitCheck();

      const user = userEvent.setup();
      const [upButton] = getButtons();
      await user.tab();
      expect(upButton).toHaveFocus();

      await user.keyboard('{ >}');
      expect(container.scrollBy).not.toHaveBeenCalled();

      rerender(
        <IntlProvider locale="en">
          <ScrollButtons
            {...boardGridProps}
            boardContainer={{ current: container }}
            isSaving
          />
        </IntlProvider>
      );

      await user.keyboard('{/ }');
      expect(container.scrollBy).not.toHaveBeenCalled();
      expect(upButton).toBeDisabled();
    });
  });
});
