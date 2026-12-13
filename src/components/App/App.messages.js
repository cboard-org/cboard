import { defineMessages } from 'react-intl';

export default defineMessages({
  save: {
    id: 'cboard.components.App.save',
    defaultMessage: 'Save'
  },
  newContentAvailable: {
    id: 'cboard.components.App.newContentAvailable',
    defaultMessage: 'New content is available; please refresh.'
  },
  storageWritesBlocked: {
    id: 'cboard.components.App.storageWritesBlocked',
    defaultMessage:
      'Some changes will not be saved in this session. Cboard could not load some saved data.'
  },
  contentIsCached: {
    id: 'cboard.components.App.contentIsCached',
    defaultMessage: 'Content is cached for offline use.'
  }
});
