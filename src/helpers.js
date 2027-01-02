import mapValues from 'lodash/mapValues';

import defaultBoardSets from './api/defaultBoards';
import englishMessages from './translations/en-US.json';

/** The boards of each default set, by set key. The first is its home board. */
export const DEFAULT_BOARDS = mapValues(
  defaultBoardSets,
  ({ boards }) => boards
);

export const deepCopy = (obj) => JSON.parse(JSON.stringify(obj));

export const isDataURL = (str) =>
  typeof str === 'string' && str.startsWith('data:');

export const isLocalFileURL = (str) =>
  typeof str === 'string' && /^(file|cdvfile):/i.test(str);

export const dataURLtoBlob = (dataurl) => {
  const arr = dataurl.split(',');
  const type = arr[0].match(/:(.*?);/)[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);

  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }

  return new Blob([u8arr], { type });
};

export const blobToBase64 = async (blob) => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(reader.result);
    };
    reader.readAsDataURL(blob);
  });
};

export const convertMediaUrlToCDN = (imageUrl) => {
  const CBOARD_PRODUCTION_BLOB_CONTAINER_HOSTNAME =
    'cboardgroupdiag483.blob.core.windows.net';
  const PROTOCOL_LENGHT = 8;
  const isCboardProductionBlobContainer = imageUrl.startsWith(
    CBOARD_PRODUCTION_BLOB_CONTAINER_HOSTNAME,
    PROTOCOL_LENGHT
  );
  const cboardBlobUsingCDN = (imageUrl) => {
    const CDN_HOSTNAME = 'cdncboard.azureedge.net';
    return imageUrl.replace(
      CBOARD_PRODUCTION_BLOB_CONTAINER_HOSTNAME,
      CDN_HOSTNAME
    );
  };

  if (isCboardProductionBlobContainer) return cboardBlobUsingCDN(imageUrl);
  return null;
};

export const resolveBoardName = ({ name, nameKey }, intl) => {
  if (name) return name;
  if (nameKey && intl?.messages?.[nameKey]) {
    return intl.formatMessage({ id: nameKey });
  }
  return '';
};

export const resolveTileLabel = (tile, intl) => {
  if (!tile) {
    return '';
  }

  const { label, labelKey } = tile;

  if (label) return label;
  if (!labelKey) return '';

  const localizedLabel = intl?.messages?.[labelKey];
  if (
    typeof localizedLabel === 'string' &&
    localizedLabel.trim() &&
    Object.prototype.hasOwnProperty.call(intl.messages, labelKey)
  ) {
    return intl.formatMessage({ id: labelKey });
  }

  // A missing translation must not leave a known symbol blank and silent.
  // The bundled English catalog also works offline, without loading a locale.
  return Object.prototype.hasOwnProperty.call(englishMessages, labelKey)
    ? englishMessages[labelKey]
    : '';
};
