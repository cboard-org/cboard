import React from 'react';
import { mount } from 'enzyme';
import { shallowMatchSnapshot } from '../../common/test_utils';
import NavigationButtons from './NavigationButtons.component';

jest.mock(
  '../Communicator/CommunicatorDialog/CommunicatorDialog.messages',
  () => ({
    rootBoard: {
      id: 'cboard.components.CommunicatorDialog.rootBoard',
      defaultMessage: 'Root Board'
    }
  })
);

jest.mock('../UI/BackButton/BackButton.messages', () => ({
  back: {
    id: 'cboard.components.BackButton.back',
    defaultMessage: 'Go back'
  }
}));

let navHistory = ['some', 'id', 'toCheck', 'everything'];

const COMPONENT_PROPS = {
  navHistory,
  previousBoard: () => {
    navHistory.pop();
  },
  toRootBoard: () => {
    navHistory = [navHistory[0]];
  }
};

describe('NavigationButtons tests', () => {
  test('default renderer', () => {
    shallowMatchSnapshot(<NavigationButtons {...COMPONENT_PROPS} />);
  });

  test('renders localized aria-labels on side navigation buttons and handles clicks', () => {
    const previousBoard = jest.fn();
    const toRootBoard = jest.fn();
    const wrapper = mount(
      <NavigationButtons
        active
        isNavigationButtonsOnTheSide
        navHistory={['root', 'sub1', 'sub2']}
        previousBoard={previousBoard}
        toRootBoard={toRootBoard}
      />
    );

    const toRootBtn = wrapper.find('.SideButtonToRootBoard > button');
    const prevBtn = wrapper.find('.SideButtonPreviousBoard > button');

    expect(toRootBtn).toHaveLength(1);
    expect(toRootBtn.prop('type')).toBe('button');
    expect(toRootBtn.prop('aria-label')).toBe('Root Board');

    expect(prevBtn).toHaveLength(1);
    expect(prevBtn.prop('type')).toBe('button');
    expect(prevBtn.prop('aria-label')).toBe('Go back');

    toRootBtn.simulate('click');
    prevBtn.simulate('click');
    expect(toRootBoard).toHaveBeenCalledTimes(1);
    expect(previousBoard).toHaveBeenCalledTimes(1);

    wrapper.unmount();
  });

  test('renders localized aria-labels on floating navigation buttons when active', () => {
    const wrapper = mount(
      <NavigationButtons
        {...COMPONENT_PROPS}
        active
        isNavigationButtonsOnTheSide={false}
      />
    );

    expect(
      wrapper.find('.NavigationButton.left > button').prop('aria-label')
    ).toBe('Root Board');
    expect(
      wrapper.find('.NavigationButton.right > button').prop('aria-label')
    ).toBe('Go back');

    wrapper.unmount();
  });
});
