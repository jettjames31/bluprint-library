# Bluprint Compound Library (public SEO site)

Static, SEO-optimized pages for the Bluprint peptide/supplement library — one
page per compound, generated from the **live** Supabase `compounds` table (anon
read, RLS-scoped to visible rows). Pure static HTML → real SEO + free GitHub
Pages. Every page has a waitlist form that POSTs to the public `lead-capture`
function, so organic traffic lands in the dashboard's **Leads** page
(`source: "library:<id>"`).

- **Live:** https://jettjames31.github.io/bluprint-library/
- **Build:** `node generate.mjs` → writes `docs/` (index, `c/<id>.html`, sitemap, robots).
- **Hosting:** GitHub Pages, served from `main` branch `/docs`.
- **Auto-update:** `.github/workflows/regenerate.yml` rebuilds daily + on demand
  + when `generate.mjs` changes, committing `docs/` if anything changed. So
  editing a compound in the admin dashboard reaches the site within a day (or
  instantly via Actions → Run workflow).

## Custom domain (optional)
To serve at e.g. `getbluprinthealth.com/library`, add a `CNAME` file + point DNS
(or reverse-proxy that path). The github.io URL is indexable as-is.

## Notes
- The anon key is public by design (it ships in the app + is embedded in the
  generated pages' waitlist form). No service-role key is ever used here.
- Content is educational only — every page carries a not-medical-advice
  disclaimer; only visible (`hidden=false`) compounds are published.
