import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { injectIntl } from 'react-intl';
import KeyboardArrowDownIcon from '@material-ui/icons/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@material-ui/icons/KeyboardArrowUp';

import messages from './ScrollButtons.messages';
import '../NavigationButtons/NavigationButtons.css';

const BOTTOM_OFFSET = 7;
const TOP_OFFSET = 5;

const ScrollButtons = (props) => {
  const [isScrollTop, setScrollTop] = useState(false);
  const [isScrollDown, setScrollDown] = useState(false);

  useEffect(() => {
    const bc = props.boardContainer.current;
    if (!bc) return;
    const checkScrollLimits = (event) => {
      const scrollTop = bc.scrollTop <= TOP_OFFSET;
      const scrollDown =
          Math.round(bc.scrollHeight - bc.scrollTop - bc.clientHeight) - BOTTOM_OFFSET <= 0; // prettier-ignore
      setScrollTop(scrollTop);
      setScrollDown(scrollDown);
    };

    const timeoutId = setTimeout(() => {
      checkScrollLimits();
    }, 1);
    bc.addEventListener('scroll', checkScrollLimits);

    return () => {
      clearTimeout(timeoutId);
      bc.removeEventListener('scroll', checkScrollLimits);
    };
  }, [props.boardId, props.boardContainer, props.totalRows]);

  useEffect(() => {
    const boardContainer = props.boardContainer.current;
    if (!boardContainer) return;
    if (isScrollTop) {
      boardContainer.scrollBy(0, -TOP_OFFSET);
      return;
    }
    if (isScrollDown) boardContainer.scrollBy(0, BOTTOM_OFFSET);
  }, [isScrollDown, isScrollTop, props.boardContainer]);

  const boardContainer = props.boardContainer.current;

  const step = () => {
    const isFixedBoard = boardContainer.className.includes('Grid_root');
    const step = boardContainer.scrollHeight / props.totalRows;
    return isScrollDown && !isScrollTop && !isFixedBoard ? step - 7 : step;
  };

  const scrollUp = (event) => {
    scroll(-step());
  };

  const scrollDown = (event) => {
    scroll(step());
  };

  const scroll = (step) => {
    boardContainer.scrollBy(0, step);
  };

  if (!props.active) {
    return null;
  }

  const isScrollUpDisabled = Boolean(
    props.isNavigationButtonsOnTheSide &&
    (!props.isScroll || props.isSaving || isScrollTop)
  );
  const isScrollDownDisabled = Boolean(
    props.isNavigationButtonsOnTheSide &&
    (!props.isScroll || props.isSaving || isScrollDown)
  );

  const classScrollUp = props.isNavigationButtonsOnTheSide
    ? `SideNavigationButton SideButtonScrollUp ${
        isScrollUpDisabled ? 'disable' : ''
      }`
    : `NavigationButton top`;

  const classScrollDown = props.isNavigationButtonsOnTheSide
    ? `SideNavigationButton SideButtonScrollDown ${
        isScrollDownDisabled ? 'disable' : ''
      }`
    : 'NavigationButton bottom';

  return (
    <React.Fragment>
      <div
        className={
          props.isNavigationButtonsOnTheSide
            ? `SideNavigationButtonsContainer ScrollButtons`
            : ''
        }
      >
        {(!isScrollTop || props.isNavigationButtonsOnTheSide) && (
          <div className={classScrollUp}>
            <button
              type="button"
              aria-label={props.intl.formatMessage(messages.scrollUp)}
              onClick={scrollUp}
              disabled={isScrollUpDisabled}
            >
              <KeyboardArrowUpIcon />
            </button>
          </div>
        )}
        {(!isScrollDown || props.isNavigationButtonsOnTheSide) && (
          <div className={classScrollDown}>
            <button
              type="button"
              aria-label={props.intl.formatMessage(messages.scrollDown)}
              onClick={scrollDown}
              disabled={isScrollDownDisabled}
            >
              <KeyboardArrowDownIcon />
            </button>
          </div>
        )}
      </div>
    </React.Fragment>
  );
};

ScrollButtons.propTypes = {
  active: PropTypes.bool,
  isSaving: PropTypes.bool,
  boardContainer: PropTypes.object,
  totalRows: PropTypes.number,
  boardId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  isScroll: PropTypes.bool,
  isNavigationButtonsOnTheSide: PropTypes.bool
};

const IntlScrollButtons = injectIntl(ScrollButtons);
IntlScrollButtons.propTypes = ScrollButtons.propTypes;

export default IntlScrollButtons;
