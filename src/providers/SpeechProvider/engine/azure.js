import {
  MIN_AZURE_PITCH,
  MAX_AZURE_PITCH,
  MIN_AZURE_RATE,
  MAX_AZURE_RATE,
  MIN_AZURE_STYLE_DEGREE,
  MAX_AZURE_STYLE_DEGREE
} from '../../../components/Settings/Speech/Speech.constants';

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const toNumber = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const escapeXml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const formatNumber = (value) => String(Math.round(value * 1000) / 1000);

// Azure only applies a style or role when the voice lists it.
const getSupported = (value, supportedList) =>
  value && Array.isArray(supportedList) && supportedList.includes(value)
    ? value
    : '';

/**
 * Normalizes the user settings to values supported by the Azure SSML tags.
 * The app pitch is a multiplier (1 = default) and Azure expects a relative
 * percentage.
 */
export const getAzureProsody = ({ pitch, rate }) => {
  const pitchPercent = Math.round(
    (clamp(toNumber(pitch, 1), MIN_AZURE_PITCH, MAX_AZURE_PITCH) - 1) * 100
  );
  const azureRate = clamp(toNumber(rate, 1), MIN_AZURE_RATE, MAX_AZURE_RATE);
  return { pitchPercent, rate: azureRate };
};

/**
 * Builds the SSML for an Azure voice, or returns null when no setting differs
 * from the default so the plain text synthesis can be used.
 */
export const buildAzureSsml = (
  text,
  { voiceURI, lang, pitch, rate, style, styleDegree, role },
  voice
) => {
  const { pitchPercent, rate: azureRate } = getAzureProsody({ pitch, rate });
  const supportedStyle = getSupported(style, voice?.styleList);
  const supportedRole = getSupported(role, voice?.rolePlayList);
  const degree = supportedStyle
    ? clamp(
        toNumber(styleDegree, 1),
        MIN_AZURE_STYLE_DEGREE,
        MAX_AZURE_STYLE_DEGREE
      )
    : 1;

  const prosodyAttributes = [];
  if (pitchPercent !== 0) {
    prosodyAttributes.push(
      `pitch="${pitchPercent > 0 ? '+' : ''}${pitchPercent}%"`
    );
  }
  if (azureRate !== 1) {
    prosodyAttributes.push(`rate="${formatNumber(azureRate)}"`);
  }

  if (!prosodyAttributes.length && !supportedStyle && !supportedRole) {
    return null;
  }

  let content = escapeXml(text);
  if (prosodyAttributes.length) {
    content = `<prosody ${prosodyAttributes.join(' ')}>${content}</prosody>`;
  }
  if (supportedStyle || supportedRole) {
    const expressAttributes = [];
    if (supportedStyle) {
      expressAttributes.push(`style="${escapeXml(supportedStyle)}"`);
      if (degree !== 1) {
        expressAttributes.push(`styledegree="${formatNumber(degree)}"`);
      }
    }
    if (supportedRole) {
      expressAttributes.push(`role="${escapeXml(supportedRole)}"`);
    }
    content = `<mstts:express-as ${expressAttributes.join(' ')}>${content}</mstts:express-as>`;
  }

  return (
    '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" ' +
    'xmlns:mstts="https://www.w3.org/2001/mstts" ' +
    `xml:lang="${escapeXml(lang || 'en-US')}">` +
    `<voice name="${escapeXml(voiceURI)}">${content}</voice></speak>`
  );
};
