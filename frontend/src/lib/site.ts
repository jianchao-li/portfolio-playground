/** Site-wide constants shared by metadata, robots, sitemap and structured data. */

export const SITE_NAME = 'Portfolio Playground';

/** Canonical origin (no trailing slash), for absolute URLs in metadata. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://portfolio-playground-frontend.vercel.app'
).replace(/\/+$/, '');

export const AUTHOR = {
  name: 'Jianchao Li',
  url: 'https://jianchao.xyz',
};
/** The author's public profiles (About page and Person structured data). */
export const AUTHOR_PROFILES = [
  { label: 'GitHub', url: 'https://github.com/jianchao-li' },
  { label: 'LinkedIn', url: 'https://www.linkedin.com/in/jianchao-li/' },
  { label: 'X', url: 'https://x.com/jianchao2017' },
];
/** The project's write-up on the author's site. */
export const ABOUT_URL = 'https://jianchao.xyz/projects/portfolio-playground/';
export const SOURCE_URL = 'https://github.com/jianchao-li/portfolio-playground';
export const ISSUES_URL = `${SOURCE_URL}/issues`;
export const CHANGELOG_URL = `${SOURCE_URL}/blob/master/VERSION_HISTORY.md`;

/** Site links shown, in this order, in both the header and the footer. */
export const SITE_LINKS = [
  { key: 'about', label: 'About', href: '/about' },
  { key: 'methodology', label: 'Methodology', href: '/methodology' },
  { key: 'source', label: 'Source code', href: SOURCE_URL },
  { key: 'terms', label: 'Terms of Use', href: '/terms' },
  { key: 'privacy', label: 'Privacy', href: '/privacy' },
] as const;

/**
 * Whether search engines may index this deployment. Vercel preview and
 * development deployments set VERCEL_ENV to something other than
 * "production"; outside Vercel (VERCEL_ENV unset) indexing is allowed.
 */
export const INDEXABLE = !process.env.VERCEL_ENV || process.env.VERCEL_ENV === 'production';

/** Default social image (public/og.jpg). */
export const OG_IMAGE = {
  url: '/og.jpg',
  width: 1200,
  height: 630,
  alt: 'Portfolio Playground comparing S&P 500, developed and emerging markets',
};

/**
 * Open Graph fields every page shares. Next.js replaces (doesn't merge) a
 * parent's openGraph/twitter objects, so pages spread these in.
 */
export const OPEN_GRAPH_DEFAULTS = { siteName: SITE_NAME, locale: 'en_US' } as const;
export const TWITTER_DEFAULTS = { card: 'summary_large_image' } as const;
