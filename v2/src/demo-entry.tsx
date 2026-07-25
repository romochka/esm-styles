// esm-styles v2 — точка входа статического рендера dream (собирает esbuild).

import { renderToStaticMarkup } from 'react-dom/server'
import Layout from '../dream/app/layout'
import HomePage from '../dream/app/page'
import StoryPage from '../dream/app/story/[slug]/page'
import ArchivePage from '../dream/app/archive/page'

export const pages: Record<string, { title: string; html: () => string }> = {
  'index.html': {
    title: 'Multiverse Daily',
    html: () =>
      renderToStaticMarkup(
        <Layout section="today">
          <HomePage />
        </Layout>
      ),
  },
  'story.html': {
    title: 'A Door Opens in the Fourteenth Universe — Multiverse Daily',
    html: () =>
      renderToStaticMarkup(
        <Layout section="story">
          <StoryPage />
        </Layout>
      ),
  },
  'archive.html': {
    title: 'Archive — Multiverse Daily',
    html: () =>
      renderToStaticMarkup(
        <Layout section="archive">
          <ArchivePage />
        </Layout>
      ),
  },
}
