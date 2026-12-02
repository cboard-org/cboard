import React from 'react';
import { mount } from 'enzyme';
import ScrollButtons from './ScrollButtons';

jest.mock('./ScrollButtons.messages', () => ({
  scrollUp: {
    id: 'cboard.components.ScrollButtons.scrollUp',
    defaultMessage: 'Scroll up'
  },
  scrollDown: {
    id: 'cboard.components.ScrollButtons.scrollDown',
    defaultMessage: 'Scroll down'
  }
}));

const createBoardContainerRef = () => ({
  current: {
    scrollTop: 50,
    scrollHeight: 600,
    clientHeight: 300,
    className: '',
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    scrollBy: jest.fn()
  }
});

describe('ScrollButtons tests', () => {
  test('renders nothing when inactive', () => {
    const boardContainer = createBoardContainerRef();
    const wrapper = mount(
      <ScrollButtons
        active={false}
        boardContainer={boardContainer}
        totalRows={4}
        boardId="root"
        isScroll
        isNavigationButtonsOnTheSide
      />
    );

    expect(wrapper.find('button')).toHaveLength(0);
    wrapper.unmount();
  });

  test('renders localized aria-labels on side scroll buttons and scrolls on click', () => {
    const boardContainer = createBoardContainerRef();
    const wrapper = mount(
      <ScrollButtons
        active
        boardContainer={boardContainer}
        totalRows={4}
        boardId="root"
        isScroll
        isNavigationButtonsOnTheSide
      />
    );

    const scrollUpBtn = wrapper.find('.SideButtonScrollUp > button');
    const scrollDownBtn = wrapper.find('.SideButtonScrollDown > button');

    expect(scrollUpBtn).toHaveLength(1);
    expect(scrollUpBtn.prop('type')).toBe('button');
    expect(scrollUpBtn.prop('aria-label')).toBe('Scroll up');

    expect(scrollDownBtn).toHaveLength(1);
    expect(scrollDownBtn.prop('type')).toBe('button');
    expect(scrollDownBtn.prop('aria-label')).toBe('Scroll down');

    scrollUpBtn.simulate('click');
    scrollDownBtn.simulate('click');

    expect(boardContainer.current.scrollBy).toHaveBeenNthCalledWith(1, 0, -150);
    expect(boardContainer.current.scrollBy).toHaveBeenNthCalledWith(2, 0, 150);

    wrapper.unmount();
  });
});
