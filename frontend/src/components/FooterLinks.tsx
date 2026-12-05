import { AUTHOR, SOURCE_URL } from '@/lib/site';

/** Copyright line and site links, shared by every page's footer. */
export default function FooterLinks() {
  return (
    <p>
      © 2026 <a href={AUTHOR.url} rel="author">{AUTHOR.name}</a>
      {' · '}<a href="/about">About</a>
      {' · '}<a href={SOURCE_URL}>Source code</a>
      {' · '}<a href="/terms">Terms of Use</a>
      {' · '}<a href="/privacy">Privacy</a>
    </p>
  );
}
