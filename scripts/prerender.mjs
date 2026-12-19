import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const serverEntry = pathToFileURL(resolve(root, 'dist-server/entry-server.js')).href;
const { render, prerenderRoutes, getPageMetadata, getCanonicalUrl, getPageStructuredData } = await import(serverEntry);
const template = await readFile(resolve(dist, 'index.html'), 'utf8');
const escapeHtml = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
function replaceRequired(html, pattern, replacement, label) {
  if (!pattern.test(html)) throw new Error('Could not find ' + label + ' in the Vite HTML template.');
  return html.replace(pattern, replacement);
}
for (const route of prerenderRoutes) {
  const metadata = getPageMetadata(route.pathname);
  const canonical = getCanonicalUrl(route.pathname);
  const markup = render(route.pathname);
  let html = template;
  html = replaceRequired(html, /<title>[\s\S]*?<\/title>/, '<title>' + escapeHtml(metadata.title) + '</title>', 'title');
  html = replaceRequired(html, /<meta name="description" content="[^"]*"\s*\/>/, '<meta name="description" content="' + escapeHtml(metadata.description) + '"/>', 'meta description');
  html = replaceRequired(html, /<link rel="canonical" href="[^"]*"\s*\/>/, '<link rel="canonical" href="' + canonical + '"/>', 'canonical link');
  html = replaceRequired(html, /<meta property="og:url" content="[^"]*"\s*\/>/, '<meta property="og:url" content="' + canonical + '"/>', 'Open Graph URL');
  html = replaceRequired(html, /<meta property="og:title" content="[^"]*"\s*\/>/, '<meta property="og:title" content="' + escapeHtml(metadata.title) + '"/>', 'Open Graph title');
  html = replaceRequired(html, /<meta property="og:description" content="[^"]*"\s*\/>/, '<meta property="og:description" content="' + escapeHtml(metadata.description) + '"/>', 'Open Graph description');
  html = replaceRequired(html, /<meta name="twitter:title" content="[^"]*"\s*\/>/, '<meta name="twitter:title" content="' + escapeHtml(metadata.title) + '"/>', 'Twitter title');
  html = replaceRequired(html, /<meta name="twitter:description" content="[^"]*"\s*\/>/, '<meta name="twitter:description" content="' + escapeHtml(metadata.description) + '"/>', 'Twitter description');
  const pageSchemaPattern = /<script\b(?=[^>]*\bid=["']page-structured-data["'])[^>]*>[\s\S]*?<\/script>/i;
  const pageSchema = '<script type="application/ld+json" id="page-structured-data">' + JSON.stringify(getPageStructuredData(route.pathname)) + '</script>';
  html = pageSchemaPattern.test(html)
    ? html.replace(pageSchemaPattern, pageSchema)
    : replaceRequired(html, /<\/head>/i, pageSchema + '</head>', 'head closing tag for page structured data');
    html = replaceRequired(html, /<div id="root" data-render-path="[^"]*"><\/div>/,
    '<div id="root" data-render-path="' + route.pathname + '">' + markup + '</div>', 'application root');
  const output = resolve(dist, route.output);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, html, 'utf8');
}
console.log('Pre-rendered ' + prerenderRoutes.length + ' Capture routes for search and social crawlers.');
