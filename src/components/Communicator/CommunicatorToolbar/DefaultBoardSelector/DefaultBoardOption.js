import React, { useState } from 'react';
import { CardContent } from '@material-ui/core';
import { Card, CardMedia, Typography } from '@material-ui/core';

import { isPackagedApp } from '../../../../cordova-util';
import styles from './DefaultBoardSelector.module.css';

import messages from '../CommunicatorToolbar.messages';

const DefaultBoardOption = ({ rootBoard, onClick, intl }) => {
  const [shadow, setShadow] = useState(false);

  const onMouseOver = () => setShadow(true);
  const onMouseOut = () => setShadow(false);

  // Cordova path cannot be absolute
  const image =
    isPackagedApp() && rootBoard.caption && rootBoard.caption.search('/') === 0
      ? `.${rootBoard.caption}`
      : rootBoard.caption;

  const descriptionMessage = rootBoard.description
    ? messages[rootBoard.description]
    : null;

  return (
    <Card
      className={styles.card}
      onClick={onClick}
      onMouseOver={onMouseOver}
      onMouseOut={onMouseOut}
      raised={shadow}
    >
      {image ? (
        <CardMedia
          component="img"
          alt={intl.formatMessage(messages.defaultBoardImageAlt)}
          height="140"
          image={image}
        />
      ) : null}
      <CardContent className={styles.cardContent}>
        <Typography gutterBottom variant="h6">
          {rootBoard.name}
        </Typography>
        {descriptionMessage ? (
          <Typography variant="body2">
            {intl.formatMessage(descriptionMessage)}
          </Typography>
        ) : null}
      </CardContent>
    </Card>
  );
};

DefaultBoardOption.props = { rootBoard: null, onclick: () => {} };
export default DefaultBoardOption;
