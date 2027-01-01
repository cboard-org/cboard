import React from 'react';
import PropTypes from 'prop-types';
import usePhrasePress from './usePhrasePress';

import styles from './ImprovePhraseOutput.module.css';

import { Typography } from '@material-ui/core';
import { PlayArrow } from '@material-ui/icons';

const propTypes = {
  improvedPhrase: PropTypes.string,
  speak: PropTypes.func
};

function ImprovePhraseOutput({ improvedPhrase, speak }) {
  const play = usePhrasePress(improvedPhrase, speak);
  const enabledControllsClassname = improvedPhrase
    ? `${styles.text_and_controls} ${styles.enabled}`
    : styles.text_and_controls;

  return (
    <div tabIndex="0" className={enabledControllsClassname} {...play}>
      <Typography className={styles.text} variant="h5">
        {improvedPhrase}
      </Typography>
      {/* Keep touchend on the bar if the icon disappears during a press. */}
      {improvedPhrase && (
        <PlayArrow
          pointerEvents="none"
          className={styles.playArrow}
          fontSize="large"
        />
      )}
    </div>
  );
}

ImprovePhraseOutput.propTypes = propTypes;

export default ImprovePhraseOutput;
