import React from 'react';
import { mount } from 'enzyme';
import { FormattedMessage } from 'react-intl';

import SkipToBoard from './SkipToBoard.component';
jest.mock('./SkipToBoard.messages', () => ({
  skipToBoard: {
    id: 'cboard.components.Board.skipToBoard',
    defaultMessage: 'Skip to board'
  }
}));

const mountWithContainer = (containerHtml) => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const container = document.createElement('div');
  container.innerHTML = containerHtml;
  document.body.appendChild(container);
  const wrapper = mount(<SkipToBoard getTarget={() => container} />, {
    attachTo: host
  });
  return { wrapper, container };
};

afterEach(() => {
  document.body.innerHTML = '';
});

it('renders a link with the skip to board message', () => {
  const { wrapper } = mountWithContainer('');
  const link = wrapper.find('a.SkipToBoard');
  expect(link).toHaveLength(1);
  expect(link.find(FormattedMessage).prop('id')).toBe(
    'cboard.components.Board.skipToBoard'
  );
});

it('moves focus to the first tile when activated', () => {
  const { wrapper, container } = mountWithContainer(
    '<button class="Tile" id="first">a</button><button class="Tile">b</button>'
  );
  wrapper.find('a.SkipToBoard').simulate('click');
  expect(document.activeElement).toBe(container.querySelector('#first'));
});

it('focuses the board container when there are no tiles', () => {
  const { wrapper, container } = mountWithContainer('');
  wrapper.find('a.SkipToBoard').simulate('click');
  expect(container.getAttribute('tabindex')).toBe('-1');
  expect(document.activeElement).toBe(container);
});

it('does nothing when the board is not rendered yet', () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const wrapper = mount(<SkipToBoard getTarget={() => null} />, {
    attachTo: host
  });
  expect(() => wrapper.find('a.SkipToBoard').simulate('click')).not.toThrow();
});
