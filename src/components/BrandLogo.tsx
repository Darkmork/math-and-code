import './brand-logo.css';

type BrandLogoProps = {
  tone?: 'dark' | 'light';
  compact?: boolean;
  className?: string;
};

export function BrandLogo({ tone = 'dark', compact = false, className = '' }: BrandLogoProps) {
  const classes = ['brand-logo', `brand-logo--${tone}`, compact ? 'brand-logo--compact' : '', className]
    .filter(Boolean).join(' ');

  const source = compact
    ? '/brand/profesor-gangale-icon.png'
    : tone === 'light'
      ? '/brand/profesor-gangale-horizontal-dark.png'
      : '/brand/profesor-gangale-horizontal.png';

  return <span className={classes} aria-label="Profesor Gangale"><img className="brand-logo__image" src={source} alt="" /></span>;
}
