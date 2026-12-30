import React from 'react';
import PropTypes from 'prop-types';
import { intlShape } from 'react-intl';

import DialogContent from '@material-ui/core/DialogContent';

import defaultBoardSets from '../../../../api/defaultBoards';
import DefaultBoardOption from './DefaultBoardOption';
import { Grid } from '@material-ui/core';

const DefaultBoardsGallery = ({ onOptionClick, intl }) => {
  return (
    <DialogContent>
      <Grid container spacing={2} alignItems="stretch">
        {Object.entries(defaultBoardSets).map(([key, { manifest, boards }]) => {
          if (boards.length <= 1) return null;
          return (
            <Grid item xs={12} sm={6} key={key}>
              <DefaultBoardOption
                onClick={() => onOptionClick(key)}
                rootBoard={boards[0]}
                description={manifest.description}
                intl={intl}
              />
            </Grid>
          );
        })}
      </Grid>
    </DialogContent>
  );
};

DefaultBoardsGallery.propTypes = {
  onOptionClick: PropTypes.func.isRequired,
  intl: intlShape.isRequired
};

export default DefaultBoardsGallery;
