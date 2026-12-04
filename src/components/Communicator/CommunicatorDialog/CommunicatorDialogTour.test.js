import React from 'react';
import { mount } from 'enzyme';
import Joyride from 'react-joyride';
import CommunicatorDialogTour from './CommunicatorDialogTour.component';
import { SECTIONS } from './CommunicatorDialog.constants';

jest.mock('react-joyride', () => ({
  __esModule: true,
  default: () => null,
  STATUS: { FINISHED: 'finished', SKIPPED: 'skipped' }
}));

// react-intl is auto-mocked, so the real messages module resolves to undefined.
jest.mock('./CommunicatorDialog.messages', () => ({
  __esModule: true,
  default: new Proxy(
    {},
    {
      get: (target, prop) => ({
        id: String(prop),
        defaultMessage: String(prop)
      })
    }
  )
}));

const STATUS_ICONS_TARGET = '[name="CommunicatorDialog__PropertyOption"]';
const SEARCH_TARGET = '#CommunicatorDialog__search';

const intlMock = {
  formatMessage: ({ defaultMessage }) => defaultMessage
};

// jsdom has no layout, so getClientRects() is always empty: stub it to say
// whether the element is rendered.
const stubRendered = (element, rendered) => {
  element.getClientRects = () => (rendered ? [{}] : []);
  document.body.appendChild(element);
  return element;
};

const addSearchField = (rendered) => {
  const element = document.createElement('div');
  element.id = 'CommunicatorDialog__search';
  return stubRendered(element, rendered);
};

const addStatusIcon = (rendered) => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  element.setAttribute('name', 'CommunicatorDialog__PropertyOption');
  return stubRendered(element, rendered);
};

const mountTour = () =>
  mount(
    <CommunicatorDialogTour
      communicatorTour={{ isAllMyBoardsEnabled: true }}
      section={SECTIONS.MY_BOARDS}
      disableTour={jest.fn()}
      intl={intlMock}
    />
  );

const stepTargets = (wrapper) =>
  wrapper
    .find(Joyride)
    .prop('steps')
    .map((step) => step.target);

describe('CommunicatorDialogTour', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('keeps steps whose target is rendered', () => {
    addSearchField(true);
    addStatusIcon(true);

    const wrapper = mountTour();

    expect(stepTargets(wrapper)).toEqual([
      'body',
      SEARCH_TARGET,
      STATUS_ICONS_TARGET
    ]);
  });

  test('drops the status icons step when its svg target is hidden', () => {
    addSearchField(true);
    addStatusIcon(false);

    const wrapper = mountTour();

    expect(stepTargets(wrapper)).toEqual(['body', SEARCH_TARGET]);
  });
});
