import type { AnchorHTMLAttributes } from 'react';

export interface PoweredByMezoriaProps {
  /** Absolute platform URL supplied by the published storefront configuration. */
  platformUrl: string;
  className?: string;
}

/**
 * Small, accessible platform attribution for public seller storefronts.
 * Keep this outside the seller-editable theme schema so ordinary page edits
 * cannot accidentally remove the platform credit.
 */
export function PoweredByMezoria({ platformUrl, className }: PoweredByMezoriaProps) {
  let safeUrl: URL | null = null;
  try {
    const parsed = new URL(platformUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') safeUrl = parsed;
  } catch {
    safeUrl = null;
  }

  const classes = ['powered-by-mezoria', className].filter(Boolean).join(' ');
  const label = (
    <>
      <span aria-hidden="true">✦</span>
      <span>Powered by <strong>MÉZORIA</strong></span>
    </>
  );

  if (!safeUrl) {
    return <span className={classes} aria-label="Powered by MÉZORIA">{label}</span>;
  }

  const anchorProps: AnchorHTMLAttributes<HTMLAnchorElement> = {
    href: safeUrl.toString(),
    target: '_blank',
    rel: 'noopener noreferrer',
    className: classes,
    'aria-label': 'Powered by MÉZORIA — visit the platform',
  };

  return <a {...anchorProps}>{label}</a>;
}
