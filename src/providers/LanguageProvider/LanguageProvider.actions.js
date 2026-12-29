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

// For changes the user did not ask for: a voice of the same language stays,
// whatever its region.
export function changeLangKeepingVoice(lang) {
  return { ...changeLang(lang), keepVoice: true };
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
