import {
  CHANGE_LANG,
  SET_LANGS,
  SET_DOWNLOADING_LANG
} from './LanguageProvider.constants';

export function changeLang(lang, isNewVoiceAvailable = false) {
  return {
    type: CHANGE_LANG,
    lang,
    isNewVoiceAvailable
  };
}

export function setLangs(langs, localLangs, voiceLangs) {
  return {
    type: SET_LANGS,
    langs,
    localLangs,
    voiceLangs
  };
}

export function setDownloadingLang(downloadingLangData) {
  return {
    type: SET_DOWNLOADING_LANG,
    downloadingLangData
  };
}
