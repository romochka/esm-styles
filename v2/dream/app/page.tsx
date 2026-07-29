import Story, { type StoryData } from '../components/story'

const stories: StoryData[] = [
  {
    title: 'A Door Opens in the Fourteenth Universe',
    subtitle: 'Nobody expected it to be unlocked',
    snippet: 'The handle turned easily, as if it had been waiting…',
    image: '/img/fourteenth-door.svg',
    link: '/story/fourteenth-door',
    author: {
      avatar: '/img/authors/vera.svg',
      name: 'Vera Klimova',
      date: '2026-07-21',
    },
  },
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
    snippet: 'It takes one memory per book, and it always chooses well…',
    image: '/img/library.svg',
    link: '/story/library',
    author: {
      avatar: '/img/authors/june.svg',
      name: 'June Okafor',
      date: '2026-07-17',
    },
  },
  {
    title: 'Weather Report from the Inner Moons',
    subtitle: 'Cloudy, with a chance of yesterday',
    snippet: 'Forecasters warn that Tuesday may occur twice this week…',
    image: '/img/moons.svg',
    link: '/story/moons',
    author: {
      avatar: '/img/authors/vera.svg',
      name: 'Vera Klimova',
      date: '2026-07-15',
    },
  },
  {
    title: 'On the Etiquette of Meeting Yourself',
    subtitle: 'A field guide for crowded timelines',
    snippet: 'Rule one: let the earlier you speak first…',
    image: '/img/etiquette.svg',
    link: '/story/etiquette',
    author: {
      avatar: '/img/authors/milo.svg',
      name: 'Milo Ferrant',
      date: '2026-07-12',
    },
  },
]

const HomePage = () => {
  return (
    <main className="HomePage">
      <h2>Today</h2>
      <section className="feed">
        {stories.map((story, index) => (
          <Story key={story.link} compact urgent={index === 0} {...story} />
        ))}
      </section>
    </main>
  )
}

export default HomePage
