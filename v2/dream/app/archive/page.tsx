interface ArchiveEntry {
  title: string
  link: string
  date: string
}

const years: { year: number; entries: ArchiveEntry[] }[] = [
  {
    year: 2026,
    entries: [
      { title: 'A Door Opens in the Fourteenth Universe', link: '/story/fourteenth-door', date: '2026-07-21' },
      { title: 'Cartographers of the Tide', link: '/story/tide', date: '2026-07-19' },
      { title: 'The Library That Borrows Back', link: '/story/library', date: '2026-07-17' },
      { title: 'Weather Report from the Inner Moons', link: '/story/moons', date: '2026-07-15' },
    ],
  },
  {
    year: 2025,
    entries: [
      { title: 'The Year the Echo Arrived First', link: '/story/echo', date: '2025-11-02' },
      { title: 'Notes on Parallel Gardening', link: '/story/gardening', date: '2025-08-14' },
      { title: 'Interview with a Retired Constellation', link: '/story/constellation', date: '2025-03-30' },
    ],
  },
]

const ArchivePage = () => {
  return (
    <main className="ArchivePage">
      <h2>Archive</h2>
      {years.map(({ year, entries }) => (
        <section key={year}>
          <h3>{year}</h3>
          <ul>
            {entries.map((entry) => (
              <li key={entry.link}>
                <a href={entry.link}>{entry.title}</a>
                <time>{entry.date}</time>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  )
}

export default ArchivePage
