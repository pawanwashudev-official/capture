import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { AppShell } from './App';
export { getPageMetadata, getCanonicalUrl, getPageStructuredData, prerenderRoutes } from './seo';
export function render(url: string): string {
  return renderToString(<MemoryRouter initialEntries={[url]}><AppShell /></MemoryRouter>);
}
