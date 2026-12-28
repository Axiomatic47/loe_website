import type { NextConfig } from 'next';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Legacy URL space — real permanent redirects compiled from data. They
// replace the vite client resolvers; public/_redirects (same frozen map,
// forced 301s, evaluated first) deliberately STAYS as the backstop layer
// for URLs cited in filed legal documents.
// - legacy-routes.json: the FROZEN positional→descriptive map (Phase 1;
//   684 URLs; regenerate never — it is a historical contract).
// - next-redirects.json: data-derived grammars (section-index forms, doc-id
//   alias spellings, Acosta arithmetic links, collection aliases) —
//   regenerate via `npm run generate-next-redirects` after content changes.
function loadRules(file: string): Array<{ source: string; destination: string }> {
  const raw = JSON.parse(readFileSync(join(__dirname, 'scripts', 'data', file), 'utf8'));
  // legacy-routes.json uses {from,to}; next-redirects.json uses {source,destination}
  return raw.map((r: Record<string, string>) => ({
    source: r.source ?? r.from,
    destination: r.destination ?? r.to,
  }));
}

// The security headers of every page (the same set netlify.toml gives the static files). `next dev` compiles with eval
// and reloads over a socket, so a dev page is allowed those two.
function securityHeaders(): Array<{ key: string; value: string }> {
  const { headers, csp } = JSON.parse(readFileSync(join(__dirname, 'scripts', 'data', 'security-headers.json'), 'utf8')) as {
    headers: Record<string, string>;
    csp: Record<string, string[]>;
  };
  const dev: Record<string, string[]> = process.env.NODE_ENV === 'development' ? { 'script-src': ["'unsafe-eval'"], 'connect-src': ['ws:'] } : {};
  const policy = Object.entries(csp).map(([name, values]) => [name, ...values, ...(dev[name] ?? [])].join(' ')).join('; ');
  return [...Object.entries(headers).map(([key, value]) => ({ key, value })), { key: 'Content-Security-Policy', value: policy }];
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders() }];
  },
  // The Studio's SITES preview opens the dev server by address; Next otherwise blocks its own
  // dev resources cross-origin and the PDF viewer never receives its worker (dev only).
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  experimental: {
    // forward browser console errors to the dev terminal WITH file:line, so the Studio's issue
    // capture can route them to the website seat (studio-spec ask, 2026-09-15). Under
    // `experimental` in Next 16.2 — `next build` rejects it at the top level — and it warns that
    // the key "has moved to logging.browserToTerminal"; that successor is boolean | 'error' | 'warn'
    // with NO source-location option (checked in the 16.2.10 schema), so the deprecated key stays
    // until Next carries file:line elsewhere. The warning at build is expected.
    browserDebugInfoInTerminal: { showSourceLocation: true },
  },
  // Static corpus is served from public/ exactly as on the vite site;
  // next/image + Netlify image CDN adoption is Phase 4.
  images: { unoptimized: true },
  // A few pages read JSON indexes from public/ at BUILD time (authority map,
  // scotus indexes, research manifests). Output tracing saw those dynamic fs
  // paths and pulled the entire public/ corpus (~920MB of court PDFs and
  // exhibits) into the serverless handler, blowing Netlify's function upload
  // limit. Every route is fully prerendered (dynamicParams=false, no
  // revalidation), so the handler never re-renders and never needs public/ —
  // the CDN serves it. Keep content/** traced (small) as render-input safety.
  // 2026-10-18: a dynamic path.resolve in src/lib/immunity-timeline.server.ts made the trace sweep the project ROOT
  // (public/ stayed out by the rule below) and the handler reached 1.7 GB — testimonies/ 1.0 GB and testimony_queue/
  // 131 MB, both build-time inputs of prerendered pages (the composition pages, /for-journalists, /timeline). The
  // source is fixed (a tracer hint); these rules keep the two corpora out of the handler whatever a future path does.
  outputFileTracingExcludes: {
    '*': ['./public/**', 'public/**', './testimonies/**', 'testimonies/**', './testimony_queue/**', 'testimony_queue/**'],
  },
  // the Case Review window (public/casereview/vendor, the Studio's) reads the Studio's three API routes; the site serves
  // them static — public/_redirects carries the same rules for Netlify, these make `next start` answer them too. The
  // file route needs one rule per served document because the host file is the docket slug (74.pdf), not <id>.pdf.
  // A SECOND CASE (2026-10-10): its bundle sits at public/casereview/<slug>/data/ and its rules are keyed on the query the
  // window sends when the page URL carries ?projroot=<slug> (`?root=<slug>` on all three fetches) — `has: query root`,
  // written BEFORE the default case's bare rules, which match under any query. One shape, read from the bundles on disk.
  async rewrites() {
    type Files = Record<string, { path: string | null }>;
    const p2r = (s: string) => s.replace(/[()[\]{}*+?:$|^\\]/g, '\\$&');
    const rulesFor = (dataUrl: string, filesPath: string, root: string | null) => {
      const has = root ? { has: [{ type: 'query' as const, key: 'root', value: root }] } : {};
      const rules = [
        { source: '/api/casereview/docs', destination: `${dataUrl}/docs.json`, ...has },
        { source: '/api/casereview/links/:id', destination: `${dataUrl}/links/:id.json`, ...has },
      ];
      try {
        const files = JSON.parse(readFileSync(filesPath, 'utf8')) as Files;
        // the window requests /api/casereview/file/<encodeURIComponent(id)>; Next matches a rewrite against the request
        // path AS SENT (the compiled regex is tested on the undecoded pathname — measured 2026-10-01), so a case-law id
        // with spaces, commas or parentheses gets its rule in the two encoded forms public/_redirects carries for Netlify
        // (encodeURIComponent, and encodeURI when a browser would normalise to it), path-to-regexp's syntax characters escaped
        for (const [id, f] of Object.entries(files)) {
          if (!f.path) continue;
          const forms = /^[A-Za-z0-9._-]+$/.test(id) ? [id] : [...new Set([encodeURIComponent(id), encodeURI(id)])].map(p2r);
          for (const src of forms) rules.push({ source: `/api/casereview/file/${src}`, destination: f.path, ...has });
        }
      } catch { /* no bundle yet: the two JSON routes alone */ }
      return rules;
    };
    const cr = join(process.cwd(), 'public', 'casereview');
    // the host table, served where the Studio serves its lane list (the review-mode standard R3/R4, 2026-10-21):
    // the window's head row and lane picker read one shape on both hosts
    const hosts = [{ source: '/api/casereview/cases', destination: '/casereview/hosts.json' }];
    const keyed: ReturnType<typeof rulesFor> = [];
    try {
      for (const e of readdirSync(cr, { withFileTypes: true })) {
        if (!e.isDirectory() || e.name === 'data' || e.name === 'vendor') continue;
        if (!existsSync(join(cr, e.name, 'data', 'files.json'))) continue;
        keyed.push(...rulesFor(`/casereview/${e.name}/data`, join(cr, e.name, 'data', 'files.json'), e.name));
      }
    } catch { /* no casereview dir at all */ }
    return [...hosts, ...keyed, ...rulesFor('/casereview/data', join(cr, 'data', 'files.json'), null)];
  },
  async redirects() {
    return [
      // Statics (mirror public/_redirects' hand rules + vite client redirects)
      { source: '/kirchner-v-trump', destination: '/kirchner-v-johnson', permanent: true },
      { source: '/kirchner-v-trump/section/:n', destination: '/kirchner-v-johnson/section/:n', permanent: true },
      { source: '/kirchner-v-trump/:docId', destination: '/kirchner-v-johnson/:docId', permanent: true },
      { source: '/copyright', destination: '/composition/copyright', permanent: true },
      // The reviewed book's review mode is /books/<slug> itself (ink's is /work/<slug>/review); the shared research
      // modules link a cited passage as `${bookBase}/review#cite=<note>/<seq>` (immunity-timeline bookUnitHref), so the
      // /review form answers here by redirect — browsers carry the fragment through a Location without one.
      { source: '/books/:slug/review', destination: '/books/:slug', permanent: true },
      // Removed articles (owner 2026-09-15): the Abrahamic Faith Reconciliation Thesis left the site; its
      // canonical URLs — and, through the frozen positional map below, its two legacy URLs — land on the
      // Articles collection rather than a 404.
      { source: '/composition/manuscript/abrahamic-faith-reconciliation-thesis', destination: '/composition/manuscript', permanent: true },
      { source: '/composition/manuscript/abrahamic-faith-reconciliation-thesis/:path*', destination: '/composition/manuscript', permanent: true },
      ...loadRules('legacy-routes.json').map(r => ({ ...r, permanent: true })),
      ...loadRules('next-redirects.json').map(r => ({ ...r, permanent: true })),
    ];
  },
};

export default nextConfig;
