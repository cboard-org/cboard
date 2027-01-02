import { defineMessages } from 'react-intl';
import {
  DISPLAY_SIZE_STANDARD,
  DISPLAY_SIZE_LARGE,
  DISPLAY_SIZE_EXTRALARGE,
  LABEL_POSITION_ABOVE,
  LABEL_POSITION_BELOW,
  LABEL_POSITION_HIDDEN
} from './Display.constants';

export default defineMessages({
  display: {
    id: 'cboard.components.Settings.Display.display',
    defaultMessage: 'Display'
  },
  [DISPLAY_SIZE_STANDARD]: {
    id: 'cboard.components.Settings.Display.StandardSize',
    defaultMessage: 'Standard'
  },
  [DISPLAY_SIZE_LARGE]: {
    id: 'cboard.components.Settings.Display.LargeSize',
    defaultMessage: 'Large'
  },
  [DISPLAY_SIZE_EXTRALARGE]: {
    id: 'cboard.components.Settings.Display.ExtraLargeSize',
    defaultMessage: 'Extra Large'
  },
  [LABEL_POSITION_ABOVE]: {
    id: 'cboard.components.Settings.Display.LabelPositionAbove',
    defaultMessage: 'Above'
  },
  [LABEL_POSITION_BELOW]: {
    id: 'cboard.components.Settings.Display.LabelPositionBelow',
    defaultMessage: 'Below'
  },
  [LABEL_POSITION_HIDDEN]: {
    id: 'cboard.components.Settings.Display.LabelPositionHidden',
    defaultMessage: 'Hidden'
  },
  uiSize: {
    id: 'cboard.components.Settings.Display.uiSize',
    defaultMessage: 'Interface size'
  },
  uiSizeSecondary: {
    id: 'cboard.components.Settings.Display.uiSizeSecondary',
    defaultMessage: 'Change the size of buttons and controls.'
  },
  fontFamily: {
    id: 'cboard.components.Settings.Display.fontFamily',
    defaultMessage: 'Font family'
  },
  fontFamilySecondary: {
    id: 'cboard.components.Settings.Display.fontFamilySecondary',
    defaultMessage: 'Choose a font for all of Cboard.'
  },
  fontSize: {
    id: 'cboard.components.Settings.Display.fontSize',
    defaultMessage: 'Text size'
  },
  labelPosition: {
    id: 'cboard.components.Settings.Display.labelPosition',
    defaultMessage: 'Tile label position'
  },
  labelPositionSecondary: {
    id: 'cboard.components.Settings.Display.labelPositionSecondary',
    defaultMessage: 'Show labels above or below symbols, or hide them.'
  },
  outputHide: {
    id: 'cboard.components.Settings.Display.outputHide',
    defaultMessage: 'Hide the output bar'
  },
  outputHideSecondary: {
    id: 'cboard.components.Settings.Display.outputHideSecondary',
    defaultMessage: 'Hide the bar where you build a sentence.'
  },
  outputIncreaseButtons: {
    id: 'cboard.components.Settings.Display.outputIncreaseButtons',
    defaultMessage: 'Larger output buttons'
  },
  outputIncreaseButtonsSecondary: {
    id: 'cboard.components.Settings.Display.outputIncreaseButtonsSecondary',
    defaultMessage: 'Enlarge the buttons on the bar where you build a sentence.'
  },
  darkTheme: {
    id: 'cboard.components.Settings.Display.darkTheme',
    defaultMessage: 'Dark theme'
  }
});
