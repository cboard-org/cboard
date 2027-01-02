import React, { Component } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { MuiThemeProvider, createTheme } from '@material-ui/core/styles';
import amber from '@material-ui/core/colors/amber';

import RTLSupport from './RTLSupport';
import { LoadedLanguageContext } from '../LanguageProvider/LanguageProvider.container';

import { FONTS_FAMILIES, DEFAULT_FONT_FAMILY } from './ThemeProvider.constants';

const setRootFontFamily = (fontFamily) => {
  // This is to change fontFamily on all the htmlDocument.
  // This is to change every textNode that is not contaied in a Typhografy Material UI component.
  //Considere put all text in a Typhografy.
  const rootElement = document.querySelector(':root');
  rootElement.style.fontFamily = fontFamily;
};

export class ThemeProvider extends Component {
  static contextType = LoadedLanguageContext;

  static propTypes = {
    dir: PropTypes.string,
    children: PropTypes.node.isRequired,
    darkThemeActive: PropTypes.bool,
    fontFamilyName: PropTypes.string.isRequired
  };

  static defaultProps = {
    fontFamilyName: DEFAULT_FONT_FAMILY
  };

  render() {
    const { dir, children, darkThemeActive, fontFamilyName } = this.props;
    const effectiveDir = this.context ? this.context.dir : dir;

    const fontFamily = FONTS_FAMILIES.filter(
      (font) => font.fontName === fontFamilyName
    )[0].fontFamily;

    setRootFontFamily(fontFamily);

    const typography = {
      fontFamily,
      // MUI v4 shows button text in capitals by default.
      button: { textTransform: 'none' }
    };

    const lightTheme = createTheme({
      typography,
      direction: effectiveDir
    });

    const darkTheme = createTheme({
      palette: {
        type: 'dark',
        primary: {
          main: '#78909c'
        },
        secondary: amber
      },
      typography,
      direction: effectiveDir
    });

    return (
      <MuiThemeProvider theme={darkThemeActive ? darkTheme : lightTheme}>
        <RTLSupport>{children}</RTLSupport>
      </MuiThemeProvider>
    );
  }
}

const mapStateToProps = (state) => ({
  dir: state.language.dir,
  darkThemeActive: state.app.displaySettings.darkThemeActive,
  fontFamilyName: state.app.displaySettings.fontFamily
});

const mapDispatchToProps = {};

export default connect(mapStateToProps, mapDispatchToProps)(ThemeProvider);
