import Story, { type StoryData } from '../../../components/story'
import Gallery from '../../../components/gallery'

const story: StoryData = {
  title: 'A Door Opens in the Fourteenth Universe',
  subtitle: 'Nobody expected it to be unlocked',
  snippet: 'The handle turned easily, as if it had been waiting…',
  image: '/img/fourteenth-door.svg',
  link: '/story/fourteenth-door',
  author: {
    avatar: '/img/authors/vera.svg',
    name: 'Vera Klimova',
    date: '2026-07-23',
  },
}

const images: string[] = [
  '/img/field-1.svg',
  '/img/field-2.svg',
  '/img/field-3.svg',
]

const related: StoryData[] = [
  {
    title: 'Cartographers of the Tide',
    subtitle: 'Mapping seas that refuse to hold still',
    snippet: 'Every morning the coastline is somewhere else…',
    image: '/img/tide.svg',
    link: '/story/tide',
    author: {
      avatar: '/img/authors/milo.svg',
      name: 'Milo Ferrant',
      date: '2026-07-19',
    },
  },
  {
    title: 'The Library That Borrows Back',
    subtitle: 'Return policies of a sentient archive',
    snippet: 'It takes one memory per book…',
    image: '/img/library.svg',
    link: '/story/library',
    author: {
      avatar: '/img/authors/june.svg',
      name: 'June Okafor',
      date: '2026-07-17',
    },
  },
]

const renderMarkdown = (markdown: string) => markdown // вообразим рендерер

const StoryPage = () => {
  return (
    <main className="StoryPage">
      <Story {...story} />
      <section className="prose" data-content>
        {renderMarkdown(story.snippet)}
      </section>
      <Gallery images={images} caption="Field photos" />
      <nav className="related">
        <h3>Related</h3>
        {related.map((story) => (
          <Story key={story.link} compact {...story} />
        ))}
      </nav>
    </main>
  )
}

export default StoryPage
