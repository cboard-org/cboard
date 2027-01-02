import { addLocaleData } from 'react-intl';
import arLocaleData from 'react-intl/locale-data/ar';
import beLocaleData from 'react-intl/locale-data/be';
import bgLocaleData from 'react-intl/locale-data/bg';
import bnLocaleData from 'react-intl/locale-data/bn';
import csLocaleData from 'react-intl/locale-data/cs';
import daLocaleData from 'react-intl/locale-data/da';
import deLocaleData from 'react-intl/locale-data/de';
import elLocaleData from 'react-intl/locale-data/el';
import enLocaleData from 'react-intl/locale-data/en';
import esLocaleData from 'react-intl/locale-data/es';
import faLocaleData from 'react-intl/locale-data/fa';
import fiLocaleData from 'react-intl/locale-data/fi';
import filLocaleData from 'react-intl/locale-data/fil';
import frLocaleData from 'react-intl/locale-data/fr';
import heLocaleData from 'react-intl/locale-data/he';
import hiLocaleData from 'react-intl/locale-data/hi';
import hrLocaleData from 'react-intl/locale-data/hr';
import huLocaleData from 'react-intl/locale-data/hu';
import idLocaleData from 'react-intl/locale-data/id';
import itLocaleData from 'react-intl/locale-data/it';
import jaLocaleData from 'react-intl/locale-data/ja';
import kmLocaleData from 'react-intl/locale-data/km';
import koLocaleData from 'react-intl/locale-data/ko';
import loLocaleData from 'react-intl/locale-data/lo';
import mkLocaleData from 'react-intl/locale-data/mk';
import mlLocaleData from 'react-intl/locale-data/ml';
import nbLocaleData from 'react-intl/locale-data/nb';
import neLocaleData from 'react-intl/locale-data/ne';
import nlLocaleData from 'react-intl/locale-data/nl';
import noLocaleData from 'react-intl/locale-data/no';
import plLocaleData from 'react-intl/locale-data/pl';
import ptLocaleData from 'react-intl/locale-data/pt';
import roLocaleData from 'react-intl/locale-data/ro';
import ruLocaleData from 'react-intl/locale-data/ru';
import siLocaleData from 'react-intl/locale-data/si';
import skLocaleData from 'react-intl/locale-data/sk';
import sqLocaleData from 'react-intl/locale-data/sq';
import srLocaleData from 'react-intl/locale-data/sr';
import svLocaleData from 'react-intl/locale-data/sv';
import thLocaleData from 'react-intl/locale-data/th';
import trLocaleData from 'react-intl/locale-data/tr';
import ukLocaleData from 'react-intl/locale-data/uk';
import viLocaleData from 'react-intl/locale-data/vi';
import yueLocaleData from 'react-intl/locale-data/yue';
import zhLocaleData from 'react-intl/locale-data/zh';
import zuLocaleData from 'react-intl/locale-data/zu';
import { alpha3TToAlpha2 } from '@cospired/i18n-iso-languages';
import { alpha3ToAlpha2 } from 'i18n-iso-countries';

import { APP_LANGS, DEFAULT_LANG } from './components/App/App.constants';
import { EMPTY_VOICES } from './providers/SpeechProvider/SpeechProvider.constants';

const splitLangRgx = /[_-]+/;

// One static import per APP_LANGS prefix, so the bundle holds only these
// locales. Add an import here when adding a language; a test checks it.
addLocaleData([
  ...arLocaleData,
  ...beLocaleData,
  ...bgLocaleData,
  ...bnLocaleData,
  ...csLocaleData,
  ...daLocaleData,
  ...deLocaleData,
  ...elLocaleData,
  ...enLocaleData,
  ...esLocaleData,
  ...faLocaleData,
  ...fiLocaleData,
  ...filLocaleData,
  ...frLocaleData,
  ...heLocaleData,
  ...hiLocaleData,
  ...hrLocaleData,
  ...huLocaleData,
  ...idLocaleData,
  ...itLocaleData,
  ...jaLocaleData,
  ...kmLocaleData,
  ...koLocaleData,
  ...loLocaleData,
  ...mkLocaleData,
  ...mlLocaleData,
  ...nbLocaleData,
  ...neLocaleData,
  ...nlLocaleData,
  ...noLocaleData,
  ...plLocaleData,
  ...ptLocaleData,
  ...roLocaleData,
  ...ruLocaleData,
  ...siLocaleData,
  ...skLocaleData,
  ...sqLocaleData,
  ...srLocaleData,
  ...svLocaleData,
  ...thLocaleData,
  ...trLocaleData,
  ...ukLocaleData,
  ...viLocaleData,
  ...yueLocaleData,
  ...zhLocaleData,
  ...zuLocaleData
]);

const loadedTranslations = {};

export async function importTranslation(lang) {
  const messages = await import(`./translations/${lang}.json`);
  loadedTranslations[lang] = messages;
  return messages;
}

// For code that can't wait for an import, such as sync. The UI loads the
// active language before it renders.
export function getLoadedTranslation(lang) {
  return loadedTranslations[lang] || {};
}

// Some engines use ISO 639-2 codes like fin for Finnish. Filipino (fil)
// has no two-letter equivalent.
function standardizeLanguage(language) {
  return language.length === 3
    ? alpha3TToAlpha2(language) || language
    : language;
}

export function stripRegionCode(lang) {
  return standardizeLanguage(lang.split(splitLangRgx)[0].toLowerCase());
}

export function normalizeLanguageCode(lang) {
  const splittedLang = lang.split(splitLangRgx);
  let normalizedLang =
    splittedLang.length === 1
      ? splittedLang[0].toLowerCase()
      : `${splittedLang[0].toLowerCase()}-${splittedLang[1].toUpperCase()}`;
  return normalizedLang;
}

export function standardizeLanguageCode(lang) {
  const splittedLang = lang.split(splitLangRgx);
  if (splittedLang.length < 1) {
    return lang;
  }
  const standardLang = standardizeLanguage(splittedLang[0]);

  if (splittedLang.length === 1) {
    return standardLang;
  }

  let standardCountry =
    splittedLang[1].length === 3
      ? alpha3ToAlpha2(splittedLang[1]) || splittedLang[1]
      : splittedLang[1];

  return `${standardLang}-${standardCountry}`;
}

function getLanguageCode(voiceLang) {
  return normalizeLanguageCode(standardizeLanguageCode(voiceLang));
}

// Current phones list Cantonese voices as yue-HK. Azure, Windows and older iOS
// list them as zh-HK, a region of Chinese.
function isHongKongVoice(voiceLang) {
  return ['yue-HK', 'zh-HK'].includes(getLanguageCode(voiceLang));
}

// A zh-HK voice speaks both: people who use the app in Chinese can choose it.
export function isVoiceInLang(voiceLang, lang) {
  const locale = stripRegionCode(lang);
  return (
    stripRegionCode(voiceLang) === locale ||
    (locale === 'yue' && isHongKongVoice(voiceLang))
  );
}

export function getDefaultLang(langs) {
  const deviceLanguage = stripRegionCode(window.navigator.language);
  for (let i = 0; i < langs.length; i++) {
    if (deviceLanguage === stripRegionCode(langs[i])) {
      return langs[i];
    }
  }
  return langs.includes(DEFAULT_LANG) ? DEFAULT_LANG : langs[0];
}

export function getVoicesLangs(voices) {
  let langs = [...new Set(voices.map((voice) => voice.lang))].sort();
  langs = langs.map((lang) => standardizeLanguageCode(lang));
  langs = langs.map((lang) => normalizeLanguageCode(lang));
  if (langs.includes('zh-HK')) langs.push('yue-HK');
  langs = [...new Set(langs)].sort();
  return langs.filter((lang) => APP_LANGS.includes(lang));
}

export function getSupportedLangs(voices) {
  let supportedLangs = [];
  if (voices.length) {
    const sLanguages = getVoicesLangs(voices);
    if (sLanguages !== undefined && sLanguages.length) {
      supportedLangs = sLanguages;
      //hack just for Alfanum Serbian voices
      //https://github.com/cboard-org/cboard/issues/715
      if (supportedLangs.includes('sr-RS')) {
        supportedLangs.push('sr-SP');
      }
      //hack just for Tetum language
      //https://github.com/cboard-org/cboard/issues/848
      if (
        supportedLangs.includes('pt-BR') ||
        supportedLangs.includes('pt-PT')
      ) {
        supportedLangs.push('pt-TL');
      }
      //Delete zu from supportedLangs
      supportedLangs = supportedLangs.filter((lang) => !lang.startsWith('zu-'));
    }
  }
  return supportedLangs;
}

export function filterLocalLangs(voices) {
  let localVoices = [
    ...new Set(voices.filter((voice) => voice.voiceSource === 'local'))
  ].sort();
  let localLangs = localVoices.map((voice) => voice.lang);
  localLangs = localLangs.map((lang) => standardizeLanguageCode(lang));
  localLangs = localLangs.map((lang) => normalizeLanguageCode(lang));
  if (localLangs.includes('zh-HK')) localLangs.push('yue-HK');
  localLangs = [...new Set(localLangs)].sort();
  //hack to allow download sr-RS like sr-SP
  if (localLangs.includes('sr-RS')) localLangs.push('sr-SP');
  //Delete zu from localLangs
  return localLangs.filter(
    (lang) => APP_LANGS.includes(lang) && !lang.startsWith('zu-')
  );
}

export function getVoiceURI(language, voices) {
  let nVoices = voices.map(({ voiceURI, name, lang }) => ({
    voiceURI,
    name,
    lang: normalizeLanguageCode(standardizeLanguageCode(lang))
  }));

  // special case for tetum-language
  if (language === 'pt-TL') {
    const langs = voices.map((voice) => voice.lang);
    if (langs.includes('pt-PT')) {
      language = 'pt-PT';
    } else if (langs.includes('pt-BR')) {
      language = 'pt-BR';
    }
  }

  // Azure lists mainland Cantonese voices (yue-CN) before the Hong Kong ones.
  const hongKongVoice =
    language === 'yue-HK' &&
    nVoices.find((voice) => isHongKongVoice(voice.lang));
  const nVoice =
    hongKongVoice ||
    nVoices.find((voice) => isVoiceInLang(voice.lang, language));
  return typeof nVoice !== 'undefined' ? nVoice.voiceURI : EMPTY_VOICES;
}
