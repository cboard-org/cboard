import fs from 'fs';
import path from 'path';

describe('viewport meta tag', () => {
  const html = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'index.html'),
    'utf8'
  );
  const match = html.match(/<meta\s+name="viewport"\s+content="([^"]*)"/);

  it('is present', () => {
    expect(match).not.toBeNull();
  });

  it('allows pinch-zoom (WCAG 1.4.4)', () => {
    const content = match[1];
    expect(content).not.toMatch(/user-scalable\s*=\s*(no|0)/i);
    expect(content).not.toMatch(/maximum-scale\s*=\s*1(\.0*)?(?![\d.])/i);
  });
});
