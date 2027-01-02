import React from 'react';
import PropTypes from 'prop-types';
import { FormattedMessage } from 'react-intl';
import Switch from '@material-ui/core/Switch';
import Paper from '@material-ui/core/Paper';
import List from '@material-ui/core/List';
import ListItem from '@material-ui/core/ListItem';
import ListItemText from '@material-ui/core/ListItemText';
import Divider from '@material-ui/core/Divider';
import MenuItem from '@material-ui/core/MenuItem';
import FormControl from '@material-ui/core/FormControl';
import Select from '@material-ui/core/Select';

import FullScreenDialog from '../../UI/FullScreenDialog';
import messages from './Display.messages';

import './Display.css';
import {
  DISPLAY_SIZE_STANDARD,
  DISPLAY_SIZE_LARGE,
  DISPLAY_SIZE_EXTRALARGE,
  LABEL_POSITION_ABOVE,
  LABEL_POSITION_BELOW,
  LABEL_POSITION_HIDDEN
} from './Display.constants';

import {
  FONTS_FAMILIES,
  DEFAULT_FONT_FAMILY
} from './../../../providers/ThemeProvider/ThemeProvider.constants';

const propTypes = {
  /**
   * Callback fired when clicking the back button
   */
  onClose: PropTypes.func,
  displaySettings: PropTypes.object.isRequired,
  updateDisplaySettings: PropTypes.func.isRequired
};

class Display extends React.Component {
  constructor(props) {
    super(props);

    this.state = {
      ...props.displaySettings
    };
  }

  toggleHideOutput = () => {
    this.setState({
      hideOutputActive: !this.state.hideOutputActive
    });
  };

  toggleIncreaseOutputButtons = () => {
    this.setState({
      increaseOutputButtons: !this.state.increaseOutputButtons
    });
  };

  toggleDarkTheme = () => {
    this.setState({
      darkThemeActive: !this.state.darkThemeActive
    });
  };

  onDisplaySettingsChange(displaySetting, event) {
    const {
      target: { value }
    } = event;
    this.setState({ [displaySetting]: value });
  }

  renderFontFamilySelect() {
    const name = 'fontFamily';
    const actualFont = FONTS_FAMILIES.filter(
      (font) => font.fontName === this.state[name]
    )[0];

    return (
      <FormControl>
        <Select
          labelId={`display-${name}-label`}
          id={name}
          name={name}
          value={actualFont?.fontName || DEFAULT_FONT_FAMILY}
          onChange={(e) => this.onDisplaySettingsChange(name, e)}
          style={{ fontFamily: actualFont?.fontFamily }}
        >
          {FONTS_FAMILIES.map((font) => (
            <MenuItem
              key={font?.fontName}
              value={font?.fontName}
              style={{ fontFamily: font?.fontFamily }}
            >
              {font.fontName}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    );
  }

  renderSelect(name) {
    return (
      <FormControl>
        <Select
          labelId={`display-${name}-label`}
          id={name}
          name={name}
          value={this.state[name]}
          onChange={(e) => this.onDisplaySettingsChange(name, e)}
        >
          <MenuItem
            value={
              name === 'labelPosition'
                ? LABEL_POSITION_ABOVE
                : DISPLAY_SIZE_STANDARD
            }
          >
            {this.props.intl.formatMessage(
              name === 'labelPosition'
                ? messages[LABEL_POSITION_ABOVE]
                : messages[DISPLAY_SIZE_STANDARD]
            )}
          </MenuItem>
          <MenuItem
            value={
              name === 'labelPosition'
                ? LABEL_POSITION_BELOW
                : DISPLAY_SIZE_LARGE
            }
          >
            {this.props.intl.formatMessage(
              name === 'labelPosition'
                ? messages[LABEL_POSITION_BELOW]
                : messages[DISPLAY_SIZE_LARGE]
            )}
          </MenuItem>
          <MenuItem
            value={
              name === 'labelPosition'
                ? LABEL_POSITION_HIDDEN
                : DISPLAY_SIZE_EXTRALARGE
            }
          >
            {this.props.intl.formatMessage(
              name === 'labelPosition'
                ? messages[LABEL_POSITION_HIDDEN]
                : messages[DISPLAY_SIZE_EXTRALARGE]
            )}
          </MenuItem>
        </Select>
      </FormControl>
    );
  }

  onSubmit() {
    this.props.updateDisplaySettings(this.state);
  }

  render() {
    const { onClose } = this.props;
    return (
      <FullScreenDialog
        open
        title={<FormattedMessage {...messages.display} />}
        onClose={onClose}
        onSubmit={this.onSubmit.bind(this)}
      >
        <Paper className="Display">
          <List>
            <ListItem className="Display__selectRow">
              <ListItemText
                primaryTypographyProps={{ id: 'display-uiSize-label' }}
                primary={<FormattedMessage {...messages.uiSize} />}
                secondary={<FormattedMessage {...messages.uiSizeSecondary} />}
              />
              {this.renderSelect('uiSize')}
            </ListItem>
            <Divider />
            <ListItem className="Display__selectRow">
              <ListItemText
                primaryTypographyProps={{ id: 'display-fontFamily-label' }}
                primary={<FormattedMessage {...messages.fontFamily} />}
                secondary={
                  <FormattedMessage {...messages.fontFamilySecondary} />
                }
              />
              {this.renderFontFamilySelect()}
            </ListItem>
            <Divider />
            <ListItem className="Display__selectRow">
              <ListItemText
                primaryTypographyProps={{ id: 'display-fontSize-label' }}
                primary={<FormattedMessage {...messages.fontSize} />}
              />
              {this.renderSelect('fontSize')}
            </ListItem>
            <Divider />
            <ListItem>
              <ListItemText
                primaryTypographyProps={{ id: 'display-outputHide-label' }}
                primary={<FormattedMessage {...messages.outputHide} />}
                secondary={
                  <FormattedMessage {...messages.outputHideSecondary} />
                }
              />
              <Switch
                inputProps={{ 'aria-labelledby': 'display-outputHide-label' }}
                checked={this.state.hideOutputActive}
                onChange={this.toggleHideOutput}
                value="active"
                color="secondary"
              />
            </ListItem>
            <Divider />
            <ListItem>
              <ListItemText
                primaryTypographyProps={{
                  id: 'display-outputIncreaseButtons-label'
                }}
                primary={
                  <FormattedMessage {...messages.outputIncreaseButtons} />
                }
                secondary={
                  <FormattedMessage
                    {...messages.outputIncreaseButtonsSecondary}
                  />
                }
              />
              <Switch
                inputProps={{
                  'aria-labelledby': 'display-outputIncreaseButtons-label'
                }}
                checked={this.state.increaseOutputButtons ? true : false}
                onChange={this.toggleIncreaseOutputButtons}
                value="active"
                color="secondary"
              />
            </ListItem>
            <Divider />
            <ListItem className="Display__selectRow">
              <ListItemText
                primaryTypographyProps={{ id: 'display-labelPosition-label' }}
                primary={<FormattedMessage {...messages.labelPosition} />}
                secondary={
                  <FormattedMessage {...messages.labelPositionSecondary} />
                }
              />
              {this.renderSelect('labelPosition')}
            </ListItem>
            <Divider />
            <ListItem>
              <ListItemText
                primaryTypographyProps={{ id: 'display-darkTheme-label' }}
                primary={<FormattedMessage {...messages.darkTheme} />}
              />
              <Switch
                inputProps={{ 'aria-labelledby': 'display-darkTheme-label' }}
                checked={this.state.darkThemeActive}
                onChange={this.toggleDarkTheme}
                value="active"
                color="secondary"
              />
            </ListItem>
          </List>
        </Paper>
      </FullScreenDialog>
    );
  }
}

Display.propTypes = propTypes;

export default Display;
