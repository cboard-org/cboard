import { buildAzureSsml } from './azure';

const voice = {
  styleList: ['cheerful'],
  rolePlayList: ['Girl']
};
const base = { voiceURI: 'en-US-JennyNeural', lang: 'en-US' };

describe('buildAzureSsml', () => {
  it('returns null when every setting is the default', () => {
    expect(
      buildAzureSsml('Hi', { ...base, pitch: 1, rate: 1 }, voice)
    ).toBeNull();
  });

  it('changes only the prosody attributes that differ', () => {
    expect(buildAzureSsml('Hi', { ...base, pitch: 0.8, rate: 1 }, voice)).toBe(
      '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" ' +
        'xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="en-US">' +
        '<voice name="en-US-JennyNeural"><prosody pitch="-20%">Hi</prosody>' +
        '</voice></speak>'
    );
  });

  it('keeps pitch and rate inside the Azure ranges', () => {
    const ssml = buildAzureSsml('Hi', { ...base, pitch: 2, rate: 0 }, voice);

    expect(ssml).toContain('pitch="+50%"');
    expect(ssml).toContain('rate="0.5"');
  });

  it('adds the role and a style intensity other than the default', () => {
    const ssml = buildAzureSsml(
      'Hi',
      { ...base, style: 'cheerful', styleDegree: 5, role: 'Girl' },
      voice
    );

    expect(ssml).toContain(
      '<mstts:express-as style="cheerful" styledegree="2" role="Girl">Hi'
    );
  });

  it('ignores a style or role the voice does not list', () => {
    expect(
      buildAzureSsml(
        'Hi',
        { ...base, style: 'angry', styleDegree: 2, role: 'Boy' },
        voice
      )
    ).toBeNull();
    expect(
      buildAzureSsml('Hi', { ...base, style: 'cheerful' }, undefined)
    ).toBeNull();
  });

  it('escapes the text and the voice name', () => {
    const ssml = buildAzureSsml(
      '<b>Tom & "Jerry"</b>',
      { ...base, voiceURI: 'a"b', rate: 1.5 },
      voice
    );

    expect(ssml).toContain('<voice name="a&quot;b">');
    expect(ssml).toContain('&lt;b&gt;Tom &amp; &quot;Jerry&quot;&lt;/b&gt;');
  });
});
