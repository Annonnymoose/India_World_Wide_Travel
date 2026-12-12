import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(WEB_ROOT, '..');
const DIST_DIR = path.join(WEB_ROOT, 'dist');
const DISCOVERED_JSON_PATH = path.join(REPO_ROOT, 'scripts', 'migration', 'output', 'discovered-urls.json');
const SCRAPED_NDJSON_PATH = path.join(REPO_ROOT, 'scripts', 'migration', 'output', 'scraped-raw.ndjson');

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function normalizeRoute(rawPath) {
  if (!rawPath) return '/';
  let clean = rawPath.split('#')[0].split('?')[0].trim();
  if (!clean.startsWith('/')) {
    clean = `/${clean}`;
  }
  clean = clean.replace(/\/{2,}/g, '/');
  if (clean.length > 1 && clean.endsWith('/')) {
    clean = clean.slice(0, -1);
  }
  return clean || '/';
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function parseRedirects(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf-8');
  const rules = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const parts = trimmed.split(/\s+/);
    if (parts.length < 2) continue;
    rules.push({
      source: parts[0],
      destination: parts[1],
      status: parts[2] || '301',
    });
  }
  return rules;
}

function loadLegacyPaths() {
  if (fs.existsSync(DISCOVERED_JSON_PATH)) {
    const items = JSON.parse(fs.readFileSync(DISCOVERED_JSON_PATH, 'utf-8'));
    if (Array.isArray(items) && items.length > 0) {
      return items
        .map((item) => normalizeRoute(item.path || item.url?.replace(/^https?:\/\/[^/]+/i, '') || '/'))
        .filter(Boolean);
    }
  }

  if (fs.existsSync(SCRAPED_NDJSON_PATH)) {
    const lines = fs.readFileSync(SCRAPED_NDJSON_PATH, 'utf-8').split(/\r?\n/).filter(Boolean);
    const paths = [];
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        if (parsed.path) paths.push(normalizeRoute(parsed.path));
      } catch {
        // skip malformed line
      }
    }
    return paths;
  }

  return null;
}

function extractMetaDescription(html) {
  const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of metaTags) {
    if (!/\bname\s*=\s*["']description["']/i.test(tag)) continue;
    const match = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (match) {
      return decodeHtmlEntities((match[1] ?? match[2] ?? '').trim());
    }
  }
  return '';
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    console.error(`[audit:build] Build output directory not found: ${DIST_DIR}`);
    console.error('Run `npm --workspace=web run build` first.');
    process.exit(1);
  }

  const allDistFiles = walkFiles(DIST_DIR);
  const htmlFiles = allDistFiles.filter((f) => f.toLowerCase().endsWith('.html'));

  const distRoutes = new Set();
  const distStaticPaths = new Set();

  for (const filePath of allDistFiles) {
    const relPosix = path.relative(DIST_DIR, filePath).split(path.sep).join('/');
    distStaticPaths.add(`/${relPosix}`);

    if (!relPosix.toLowerCase().endsWith('.html')) continue;
    if (relPosix.toLowerCase() === 'index.html') {
      distRoutes.add('/');
    } else if (relPosix.toLowerCase().endsWith('/index.html')) {
      distRoutes.add(normalizeRoute(`/${relPosix.slice(0, -'/index.html'.length)}`));
    } else {
      distRoutes.add(normalizeRoute(`/${relPosix.slice(0, -'.html'.length)}`));
    }
  }

  const redirects = parseRedirects(path.join(DIST_DIR, '_redirects'));

  function resolveRedirectTarget(routePath) {
    let current = normalizeRoute(routePath);
    for (let hop = 0; hop < 3; hop++) {
      const exact = redirects.find((r) => !r.source.endsWith('/*') && normalizeRoute(r.source) === current);
      if (exact) {
        current = normalizeRoute(exact.destination);
        continue;
      }

      const wildcard = redirects.find((r) => {
        if (!r.source.endsWith('/*')) return false;
        const prefix = normalizeRoute(r.source.slice(0, -1));
        return current === prefix || current.startsWith(`${prefix}/`);
      });

      if (wildcard) {
        const prefix = normalizeRoute(wildcard.source.slice(0, -1));
        const splat = current.slice(prefix.length).replace(/^\/+/, '');
        current = normalizeRoute(wildcard.destination.replace(':splat', splat));
        continue;
      }

      break;
    }
    return current;
  }

  function routeResolvesDirectly(routePath) {
    const norm = normalizeRoute(routePath);
    return distRoutes.has(norm) || distStaticPaths.has(norm);
  }

  function legacyRouteCovered(routePath) {
    const norm = normalizeRoute(routePath);
    if (routeResolvesDirectly(norm)) {
      return true;
    }
    const redirected = resolveRedirectTarget(norm);
    return routeResolvesDirectly(redirected);
  }

  // 1. Legacy URL Coverage
  const legacyPaths = loadLegacyPaths();
  const missingLegacyUrls = [];
  if (legacyPaths) {
    const uniqueLegacy = Array.from(new Set(legacyPaths));
    for (const p of uniqueLegacy) {
      if (!legacyRouteCovered(p)) {
        missingLegacyUrls.push(p);
      }
    }
  }

  // 2. Internal Link Integrity + 3. SEO & Markup Hygiene
  let totalBrokenLinkOccurrences = 0;
  const brokenByTarget = new Map();
  const seoIssues = [];

  for (const htmlFile of htmlFiles) {
    const relHtml = path.relative(DIST_DIR, htmlFile).split(path.sep).join('/');
    const pageRoute =
      relHtml === 'index.html'
        ? '/'
        : relHtml.endsWith('/index.html')
          ? normalizeRoute(`/${relHtml.slice(0, -'/index.html'.length)}`)
          : normalizeRoute(`/${relHtml.slice(0, -'.html'.length)}`);

    const rawHtml = fs.readFileSync(htmlFile, 'utf-8');
    const htmlWithoutScripts = rawHtml
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ');

    // SEO checks
    const titleMatch = rawHtml.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const titleText = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/\s+/g, ' ').trim()) : '';
    if (!titleText) {
      seoIssues.push(`${relHtml}: Missing or empty <title>`);
    }

    const metaDesc = extractMetaDescription(rawHtml);
    if (!metaDesc) {
      seoIssues.push(`${relHtml}: Missing or empty <meta name="description">`);
    }

    const h1Match = htmlWithoutScripts.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
    const h1Text = h1Match
      ? decodeHtmlEntities(h1Match[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
      : '';
    if (!h1Text) {
      seoIssues.push(`${relHtml}: Missing or empty <h1>`);
    }

    const bodyMatch = htmlWithoutScripts.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    const visibleText = (bodyMatch ? bodyMatch[1] : htmlWithoutScripts)
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');
    if (visibleText.includes('[object Object]')) {
      seoIssues.push(`${relHtml}: Contains literal "[object Object]" in rendered output`);
    }
    if (/\bundefined\b/.test(visibleText)) {
      seoIssues.push(`${relHtml}: Contains literal "undefined" in visible text`);
    }

    // Extract static `href="..."` attributes from `<a>` tags (skip Alpine `:href` bindings)
    const anchorTagRegex = /<a\b([^>]*)>/gi;
    let tagMatch;
    while ((tagMatch = anchorTagRegex.exec(htmlWithoutScripts)) !== null) {
      const attrs = tagMatch[1] || '';
      const hrefMatch = attrs.match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      if (!hrefMatch) continue;
      const rawHref = decodeHtmlEntities((hrefMatch[1] ?? hrefMatch[2] ?? '').trim());
      if (!rawHref || rawHref.startsWith('#')) continue;
      if (/^(mailto:|tel:|javascript:|data:)/i.test(rawHref)) continue;

      let targetPath = '';
      if (/^https?:\/\//i.test(rawHref)) {
        try {
          const parsed = new URL(rawHref);
          if (!/^(www\.)?indiaworldwidetravel\.com$/i.test(parsed.hostname)) {
            continue;
          }
          targetPath = normalizeRoute(parsed.pathname);
        } catch {
          continue;
        }
      } else if (rawHref.startsWith('//')) {
        continue;
      } else if (rawHref.startsWith('/')) {
        targetPath = normalizeRoute(rawHref);
      } else {
        const pageDir = pageRoute === '/' ? '/' : path.posix.dirname(pageRoute);
        targetPath = normalizeRoute(path.posix.resolve(pageDir, rawHref));
      }

      if (!routeResolvesDirectly(targetPath)) {
        totalBrokenLinkOccurrences += 1;
        const redirectDest = resolveRedirectTarget(targetPath);
        const isRedirectOnly = redirectDest !== targetPath && routeResolvesDirectly(redirectDest);
        const existing = brokenByTarget.get(targetPath);
        if (existing) {
          existing.count += 1;
        } else {
          brokenByTarget.set(targetPath, {
            resolved: targetPath,
            count: 1,
            sampleSource: relHtml,
            sampleHref: rawHref,
            isRedirectOnly,
            redirectDest: isRedirectOnly ? redirectDest : null,
          });
        }
      }
    }
  }

  // 4. Deployment Artifacts
  const requiredArtifacts = ['_redirects', 'robots.txt', 'sitemap-index.xml', '404.html'];
  const artifactStatus = requiredArtifacts.map((fileName) => {
    const full = path.join(DIST_DIR, fileName);
    const exists = fs.existsSync(full);
    const size = exists ? fs.statSync(full).size : 0;
    return { fileName, ok: exists && size > 0, size };
  });

  const uniqueBrokenTargets = Array.from(brokenByTarget.values()).sort(
    (a, b) => b.count - a.count || a.resolved.localeCompare(b.resolved)
  );

  // Output Concise QA Report
  console.log('\n============================================================');
  console.log(' India World Wide Travel — Post-Build QA Audit Report');
  console.log('============================================================');
  console.log(`Compiled HTML pages in web/dist : ${htmlFiles.length}`);
  if (legacyPaths) {
    const uniqueLegacyCount = new Set(legacyPaths).size;
    console.log(
      `Legacy Phase 2A URLs covered    : ${uniqueLegacyCount - missingLegacyUrls.length} / ${uniqueLegacyCount}`
    );
  } else {
    console.log('Legacy Phase 2A URLs covered    : SKIPPED (discovered-urls.json not found)');
  }
  console.log(
    `Broken internal <a> links       : ${totalBrokenLinkOccurrences} (${uniqueBrokenTargets.length} unique targets)`
  );
  console.log(`SEO & markup hygiene issues     : ${seoIssues.length}`);
  console.log('Deployment artifacts:');
  for (const art of artifactStatus) {
    console.log(`  - ${art.fileName.padEnd(20)} : ${art.ok ? `OK (${art.size} bytes)` : 'MISSING / EMPTY'}`);
  }

  if (missingLegacyUrls.length > 0) {
    console.log(`\nMissing Legacy URLs (${missingLegacyUrls.length}):`);
    for (const u of missingLegacyUrls.slice(0, 30)) {
      console.log(`  - ${u}`);
    }
    if (missingLegacyUrls.length > 30) {
      console.log(`  ...and ${missingLegacyUrls.length - 30} more`);
    }
  }

  if (uniqueBrokenTargets.length > 0) {
    console.log(`\nUnique Broken Internal Link Targets (${uniqueBrokenTargets.length}):`);
    for (const item of uniqueBrokenTargets.slice(0, 100)) {
      const redirectNote = item.isRedirectOnly ? ` [redirect-only -> ${item.redirectDest}]` : '';
      console.log(
        `  - ${item.resolved} (${item.count}x${redirectNote}) — sample: [${item.sampleSource}] href="${item.sampleHref}"`
      );
    }
    if (uniqueBrokenTargets.length > 100) {
      console.log(`  ...and ${uniqueBrokenTargets.length - 100} more`);
    }
  }

  if (seoIssues.length > 0) {
    console.log(`\nSEO / Markup Issues (${seoIssues.length}):`);
    for (const issue of seoIssues.slice(0, 30)) {
      console.log(`  - ${issue}`);
    }
    if (seoIssues.length > 30) {
      console.log(`  ...and ${seoIssues.length - 30} more`);
    }
  }

  const allArtifactsOk = artifactStatus.every((a) => a.ok);
  const passed =
    missingLegacyUrls.length === 0 &&
    totalBrokenLinkOccurrences === 0 &&
    seoIssues.length === 0 &&
    allArtifactsOk &&
    legacyPaths !== null;

  console.log('\n============================================================');
  console.log(`OVERALL QA RESULT: ${passed ? 'PASS (100% CLEAN)' : 'FAIL'}`);
  console.log('============================================================\n');

  process.exit(passed ? 0 : 1);
}

main();
