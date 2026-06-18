// Static SEO generator for the public Bluprint compound library.
//
// Fetches the live, VISIBLE compounds from Supabase (anon key — public read via
// RLS) and emits static HTML into ./docs: an index, one page per compound, a
// sitemap, and robots.txt. Pure static files → real SEO + free GitHub Pages.
// Each page has a waitlist form that POSTs to the public lead-capture function,
// so organic traffic lands in the dashboard's Leads page (source: "library").
//
// Re-run any time (locally or via .github/workflows/regenerate.yml) to pick up
// CMS edits. The anon key + URL are public by design (they ship in the app).
import { mkdir, writeFile, rm } from 'node:fs/promises'

const SUPABASE_URL = 'https://ljbkedvfaomfpjmwxbfm.supabase.co'
const ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxqYmtlZHZmYW9tZnBqbXd4YmZtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEzMTI2NDEsImV4cCI6MjA5Njg4ODY0MX0.Y98hsB0x_k5ohzU9QvtMI37IJdLQ5iJP9suely9yXYY' // public anon key (RLS-scoped read; safe to ship)
const ANON = process.env.SUPABASE_ANON_KEY || ANON_KEY
const SITE = 'https://jettjames31.github.io/bluprint-library'
const OUT = 'docs'

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
const slug = (s) =>
  String(s ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

const CSS = `
:root{--bg:#000;--surface:#0c0c0e;--surface2:#141417;--border:#26262b;--text:#f4f4f5;--dim:#a1a1aa;--faint:#71717a;--grad:linear-gradient(135deg,#a06bff,#5b8cff 55%,#37e0c8)}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.7 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
a{color:#9db4ff;text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:820px;margin:0 auto;padding:0 20px}
header.site{border-bottom:1px solid var(--border);position:sticky;top:0;background:rgba(0,0,0,.78);backdrop-filter:blur(10px);z-index:10}
header.site .wrap{display:flex;align-items:center;gap:10px;height:58px}
.logo{font-weight:700;letter-spacing:-.02em;font-size:17px;background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent}
.tag{font-size:11px;font-weight:700;letter-spacing:.14em;color:var(--faint)}
h1{font-size:30px;line-height:1.15;letter-spacing:-.02em;margin:28px 0 6px}
h2{font-size:19px;margin:30px 0 8px;letter-spacing:-.01em}
.lead{color:var(--dim);font-size:17px;margin:0 0 14px}
.badges{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}
.badge{font-size:12px;font-weight:600;padding:4px 10px;border-radius:999px;border:1px solid var(--border);background:var(--surface2);color:var(--dim)}
.card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:18px 20px;margin:14px 0}
ul.clean{margin:8px 0;padding-left:20px}ul.clean li{margin:6px 0}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
@media(max-width:640px){.grid{grid-template-columns:1fr}}
.tile{display:block;background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:16px 18px}
.tile:hover{border-color:#3a3a42;text-decoration:none}
.tile .nm{font-weight:600;color:var(--text)}
.tile .ol{color:var(--dim);font-size:13.5px;margin-top:4px}
.cta{background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:22px;margin:28px 0;text-align:center}
.cta h2{margin-top:0}
.cta form{display:flex;gap:8px;max-width:420px;margin:14px auto 0;flex-wrap:wrap}
.cta input{flex:1;min-width:200px;background:#000;border:1px solid var(--border);color:var(--text);border-radius:10px;padding:11px 13px;font-size:15px}
.cta button{border:none;border-radius:10px;padding:11px 18px;font-size:15px;font-weight:600;color:#0a0a0a;background:var(--grad);cursor:pointer}
.cta .msg{font-size:13px;color:var(--dim);margin-top:10px;min-height:18px}
.disclaimer{font-size:12.5px;color:var(--faint);border-top:1px solid var(--border);margin-top:36px;padding:18px 0 40px;line-height:1.6}
.sec-eyebrow{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--faint);font-weight:700}
.kv{color:var(--dim)}
`

const waitlistForm = (where) => `
<div class="cta">
  <h2>Track these in Bluprint</h2>
  <p class="lead" style="font-size:15px;margin:0 auto;max-width:480px">A research-grounded peptide &amp; supplement tracker with an AI coach. Join the waitlist for early access.</p>
  <form onsubmit="return joinWaitlist(event)">
    <input type="email" name="email" placeholder="you@email.com" required aria-label="Email" />
    <button type="submit">Join waitlist</button>
  </form>
  <div class="msg" id="wl-msg"></div>
</div>
<script>
async function joinWaitlist(e){
  e.preventDefault();
  var f=e.target, m=document.getElementById('wl-msg'), email=f.email.value.trim();
  m.textContent='Joining…';
  try{
    var r=await fetch('${SUPABASE_URL}/functions/v1/lead-capture',{method:'POST',headers:{'content-type':'application/json','apikey':'${ANON}'},body:JSON.stringify({email:email,source:'library:${where}',type:'waitlist'})});
    if(r.ok){m.textContent='You\\'re on the list — we\\'ll be in touch.';f.reset();}
    else{var j=await r.json().catch(function(){return{}});m.textContent=(j&&j.error)||'Something went wrong — try again.';}
  }catch(_){m.textContent='Network error — try again.';}
  return false;
}
</script>`

const DISCLAIMER = `<div class="disclaimer">Educational information only — <strong>not medical advice</strong>, and not an endorsement to use any compound. Many of these are research compounds that are <strong>not FDA-approved</strong> for human use; legality and safety vary by jurisdiction. No dosing guidance is provided. Consult a qualified physician before considering anything described here. © Bluprint Health.</div>`

function shell({ title, desc, canonical, jsonld, body }) {
  return `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canonical}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:url" content="${canonical}">
<meta name="twitter:card" content="summary">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ''}
<style>${CSS}</style></head>
<body><header class="site"><div class="wrap"><a class="logo" href="${SITE}/">Bluprint</a><span class="tag">COMPOUND LIBRARY</span></div></header>
<main class="wrap">${body}</main></body></html>`
}

const arr = (v) => (Array.isArray(v) ? v.filter(Boolean) : [])
const section = (title, html) => (html ? `<h2>${esc(title)}</h2>${html}` : '')
const list = (items) => (items.length ? `<ul class="clean">${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : '')

async function main() {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/compounds?select=id,name,one_liner,primary_category,research_status_badge,legal_status,data&hidden=eq.false&order=primary_category,name`,
    { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } },
  )
  if (!res.ok) throw new Error(`compounds fetch failed: ${res.status} ${await res.text()}`)
  const rows = await res.json()
  const ids = new Set(rows.map((r) => r.id))
  console.log(`Fetched ${rows.length} compounds`)

  await rm(OUT, { recursive: true, force: true })
  await mkdir(`${OUT}/c`, { recursive: true })

  // --- per-compound pages ---
  for (const r of rows) {
    const d = r.data || {}
    const name = r.name || d.name || r.id
    const oneLiner = r.one_liner || d.oneLiner || ''
    const cat = r.primary_category || d.primaryCategory || ''
    const badge = r.research_status_badge || d.researchStatusBadge || ''
    const legal = r.legal_status || d.legalStatus || ''
    const url = `${SITE}/c/${r.id}.html`
    const desc = `${oneLiner}${oneLiner ? ' · ' : ''}What ${name} is, how it works, researched benefits, side effects, and research status — educational info from Bluprint.`.slice(0, 180)

    const related = arr(d.researchedAlongside)
      .map((n) => ({ n, id: slug(n) }))
      .filter((x) => ids.has(x.id))

    const body = `
<a href="${SITE}/" style="font-size:13px;color:var(--faint)">← All compounds</a>
<h1>${esc(name)}</h1>
${oneLiner ? `<p class="lead">${esc(oneLiner)}</p>` : ''}
<div class="badges">
  ${cat ? `<span class="badge">${esc(cat)}</span>` : ''}
  ${badge ? `<span class="badge">${esc(badge)}</span>` : ''}
  ${arr(d.aka).length ? `<span class="badge">aka ${esc(arr(d.aka).join(', '))}</span>` : ''}
</div>
${section('What it is', d.whatItIs ? `<p>${esc(d.whatItIs)}</p>` : '')}
${section('How it works', d.howItWorks ? `<p>${esc(d.howItWorks)}</p>` : '')}
${section('Researched benefits', list(arr(d.benefits)))}
${section('Reported side effects', list(arr(d.sideEffects)))}
<div class="card">
  <div class="grid">
    <div><span class="sec-eyebrow">Research status</span><div class="kv">${esc(d.researchStatusFull || badge || '—')}</div></div>
    <div><span class="sec-eyebrow">Legal status</span><div class="kv">${esc(legal || '—')}</div></div>
    <div><span class="sec-eyebrow">WADA</span><div class="kv">${esc(d.wada || '—')}</div></div>
    <div><span class="sec-eyebrow">Type</span><div class="kv">${d.nonPeptide ? 'Non-peptide' : 'Peptide'}</div></div>
  </div>
</div>
${related.length ? `${section('Researched alongside', `<div class="badges">${related.map((x) => `<a class="badge" href="${SITE}/c/${x.id}.html">${esc(x.n)}</a>`).join('')}</div>`)}` : ''}
${waitlistForm(r.id)}
${DISCLAIMER}`

    const jsonld = {
      '@context': 'https://schema.org',
      '@type': 'MedicalWebPage',
      name: `${name} — research overview`,
      description: desc,
      url,
      about: { '@type': 'Substance', name },
      isPartOf: { '@type': 'WebSite', name: 'Bluprint Compound Library', url: SITE },
    }
    await writeFile(`${OUT}/c/${r.id}.html`, shell({ title: `${name} — benefits, research & side effects | Bluprint`, desc, canonical: url, jsonld, body }))
  }

  // --- index, grouped by category ---
  const byCat = {}
  for (const r of rows) (byCat[r.primary_category || 'Other'] ||= []).push(r)
  const cats = Object.keys(byCat).sort()
  const indexBody = `
<h1>Peptide &amp; supplement library</h1>
<p class="lead">Plain-English, research-grounded overviews of ${rows.length} compounds — what they are, how they work, and where the science stands. Educational only.</p>
${waitlistForm('index')}
${cats
  .map(
    (c) => `<h2>${esc(c)}</h2><div class="grid">${byCat[c]
      .map(
        (r) =>
          `<a class="tile" href="${SITE}/c/${r.id}.html"><div class="nm">${esc(r.name)}</div><div class="ol">${esc(r.one_liner || '')}</div></a>`,
      )
      .join('')}</div>`,
  )
  .join('')}
${DISCLAIMER}`
  await writeFile(
    `${OUT}/index.html`,
    shell({
      title: 'Peptide & Supplement Library — research overviews | Bluprint',
      desc: `Research-grounded overviews of ${rows.length} peptides and supplements — benefits, mechanisms, side effects, and research status. Educational info from Bluprint.`,
      canonical: `${SITE}/`,
      jsonld: { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Bluprint Compound Library', url: SITE },
      body: indexBody,
    }),
  )

  // --- sitemap + robots ---
  const urls = [`${SITE}/`, ...rows.map((r) => `${SITE}/c/${r.id}.html`)]
  await writeFile(
    `${OUT}/sitemap.xml`,
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls
      .map((u) => `<url><loc>${u}</loc></url>`)
      .join('')}</urlset>`,
  )
  await writeFile(`${OUT}/robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`)
  await writeFile(`${OUT}/.nojekyll`, '')
  console.log(`Wrote ${rows.length} compound pages + index + sitemap to ${OUT}/`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
