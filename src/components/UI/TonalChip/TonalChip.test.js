import React from 'react';
import { render, screen } from '@testing-library/react';
import { MuiThemeProvider, createTheme } from '@material-ui/core/styles';
import HomeIcon from '@material-ui/icons/Home';

import TonalChip from './TonalChip';

function renderChip(props, theme = createTheme()) {
  const { unmount } = render(
    <MuiThemeProvider theme={theme}>
      <TonalChip label="Root" {...props} />
    </MuiThemeProvider>
  );
  // The chip has no role; its root is the element carrying the tone classes.
  const chip = screen.getByText('Root').closest('.MuiChip-root');
  return { chip, unmount };
}

const cssFor = (element) => {
  const names = element.className.split(' ');
  return Array.from(document.styleSheets)
    .reduce(
      (rules, sheet) => rules.concat(Array.from(sheet.cssRules || [])),
      []
    )
    .filter(
      (rule) =>
        rule.selectorText &&
        names.some((name) => rule.selectorText === `.${name}.${name}`)
    )
    .map((rule) => ({
      // cssstyle only exposes a subset of properties as getters; go through
      // getPropertyValue so shorthands like background-color come back.
      background: rule.style.getPropertyValue('background-color'),
      border: rule.style.getPropertyValue('border-color'),
      color: rule.style.getPropertyValue('color')
    }));
};

describe('TonalChip', () => {
  it('renders its label and icon', () => {
    const { chip } = renderChip({ icon: <HomeIcon data-testid="home-icon" /> });

    expect(chip).toHaveTextContent('Root');
    expect(screen.getByTestId('home-icon')).toBeInTheDocument();
  });

  it('names itself after the full phrase when the label is abbreviated', () => {
    renderChip({ label: 'Root', title: 'Root Board' });

    expect(screen.getByLabelText('Root Board')).toHaveTextContent('Root');
  });

  it('tints the chip with the tone, at a specificity MUI cannot override', () => {
    const { chip } = renderChip({ tone: 'success' });
    const declarations = cssFor(chip);
    const tinted = declarations.filter((style) => style.background);
    expect(tinted).not.toHaveLength(0);
    tinted.forEach((style) => {
      expect(style.background).not.toBe('transparent');
      expect(style.border).toBeTruthy();
    });
  });

  it('tints the error tone with the theme error hue', () => {
    const theme = createTheme();
    const { chip } = renderChip({ tone: 'error' }, theme);
    const colors = cssFor(chip)
      .map((style) => style.color)
      .filter(Boolean);
    expect(colors).toContain(theme.palette.error.dark);
  });

  it('adapts the label shade to a dark theme', () => {
    const shadeFor = (theme) => {
      const { chip, unmount } = renderChip({ tone: 'success' }, theme);
      const colors = cssFor(chip)
        .map((style) => style.color)
        .filter(Boolean);
      unmount();
      return colors;
    };

    const light = shadeFor(createTheme());
    const dark = shadeFor(createTheme({ palette: { type: 'dark' } }));
    expect(light).not.toEqual([]);
    expect(dark).not.toEqual(light);
  });
});
