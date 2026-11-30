import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BrandLogo } from './BrandLogo';

describe('BrandLogo', () => {
  it('renders the complete Profesor Gangale identity with an accessible name', () => {
    const markup = renderToStaticMarkup(<BrandLogo />);

    expect(markup).toContain('aria-label="Profesor Gangale"');
    expect(markup).toContain('src="/brand/profesor-gangale-horizontal.png"');
    expect(markup).not.toContain('<svg');
  });

  it('supports the light identity for dark backgrounds', () => {
    const markup = renderToStaticMarkup(<BrandLogo tone="light" />);

    expect(markup).toContain('brand-logo--light');
    expect(markup).toContain('src="/brand/profesor-gangale-horizontal-dark.png"');
  });

  it('can render only the PG symbol in compact contexts', () => {
    const markup = renderToStaticMarkup(<BrandLogo compact />);

    expect(markup).toContain('brand-logo--compact');
    expect(markup).toContain('src="/brand/profesor-gangale-icon.png"');
  });
});
