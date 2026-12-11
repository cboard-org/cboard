import React from 'react';
import { render } from '@testing-library/react';
import { IntlProvider, injectIntl } from 'react-intl';
import CommunicatorDialogTour from './CommunicatorDialogTour.component';
import { SECTIONS } from './CommunicatorDialog.constants';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

// Records the props of the last render, so tests can read the steps the tour
// hands to Joyride.
let mockJoyrideProps;
jest.mock('react-joyride', () => ({
  __esModule: true,
  default: (props) => {
    mockJoyrideProps = props;
    return null;
  },
  STATUS: { FINISHED: 'finished', SKIPPED: 'skipped' }
}));

const STATUS_ICONS_TARGET = '[name="CommunicatorDialog__PropertyOption"]';
const SEARCH_TARGET = '#CommunicatorDialog__search';

const CommunicatorDialogTourWithIntl = injectIntl(CommunicatorDialogTour);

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

const renderTour = () =>
  render(
    <IntlProvider locale="en">
      <CommunicatorDialogTourWithIntl
        communicatorTour={{ isAllMyBoardsEnabled: true }}
        section={SECTIONS.MY_BOARDS}
        disableTour={jest.fn()}
      />
    </IntlProvider>
  );

const stepTargets = () => mockJoyrideProps.steps.map((step) => step.target);

describe('CommunicatorDialogTour', () => {
  afterEach(() => {
    mockJoyrideProps = undefined;
    document.body.innerHTML = '';
  });

  test('keeps steps whose target is rendered', () => {
    addSearchField(true);
    addStatusIcon(true);

    renderTour();

    expect(stepTargets()).toEqual(['body', SEARCH_TARGET, STATUS_ICONS_TARGET]);
  });

  test('drops the status icons step when its svg target is hidden', () => {
    addSearchField(true);
    addStatusIcon(false);

    renderTour();

    expect(stepTargets()).toEqual(['body', SEARCH_TARGET]);
  });
});
