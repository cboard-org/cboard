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

// For a language that the person picked. The app also calls changeLang itself,
// for example when the voices load.
export function chooseLang(lang, isNewVoiceAvailable) {
  return { ...changeLang(lang, isNewVoiceAvailable), isChosen: true };
}

export function setLangs(langs, localLangs) {
  return {
    type: SET_LANGS,
    langs,
    localLangs
  };
}

export function setDownloadingLang(downloadingLangData) {
  return {
    type: SET_DOWNLOADING_LANG,
    downloadingLangData
  };
}
