import { AUTHOR, SITE_LINKS } from '@/lib/site';

/** Copyright line and site links, shared by every page's footer. */
export default function FooterLinks() {
  return (
    <p>
      © 2026 <a href={AUTHOR.url} rel="author">{AUTHOR.name}</a>
      {SITE_LINKS.map(({ key, label, href }) => (
        <span key={key}>{' · '}<a href={href}>{label}</a></span>
      ))}
    </p>
  );
}
