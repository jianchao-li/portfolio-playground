import type { Metadata } from 'next';
import FooterLinks from './FooterLinks';
import { OPEN_GRAPH_DEFAULTS, SITE_NAME, TWITTER_DEFAULTS } from '@/lib/site';

/** Metadata for a plain text page (About, Terms, Privacy) at `path`. */
export function textPageMetadata(title: string, description: string, path: string): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { ...OPEN_GRAPH_DEFAULTS, title: `${title} | ${SITE_NAME}`, description, url: path, type: 'article' },
    twitter: { ...TWITTER_DEFAULTS, title: `${title} | ${SITE_NAME}`, description },
  };
}

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });

/** Layout for text pages: brand link home, title, optional last-updated date, sections. */
export default function TextPage({
  title, updated, children,
}: {
  title: string;
  /** ISO date the text last changed (shown for policies). */
  updated?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="container legal-page">
      <a className="brand" href="/">{SITE_NAME}</a>
      <article className="guide-card legal-card">
        <h1>{title}</h1>
        {updated && (
          <p className="legal-updated">
            Last updated <time dateTime={updated}>{longDate(updated)}</time>
          </p>
        )}
        {children}
      </article>
      <footer className="copyright site-footer">
        <FooterLinks />
      </footer>
    </main>
  );
}
