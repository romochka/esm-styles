import { cl } from '../../src/cl.ts'

const Nav = ({ open, section }: { open?: boolean; section?: string }) => {
  // section приходит из роутера — значение статически неизвестно,
  // поэтому классы этого элемента компилятору не видны (узел открыт)
  const somethingWentWrong = true

  const buttonClassName = somethingWentWrong ? 'wrong' : undefined

  return (
    <nav className={cl('Nav', { open }, section)}>
      <button aria-label="Menu" className={buttonClassName}>
        ☰
      </button>
      <ul>
        <li>
          <a href="/" className="active">
            Today
          </a>
        </li>
        <li>
          <a href="/archive">Archive</a>
        </li>
        <li>
          <a href="/about">About</a>
        </li>
      </ul>
    </nav>
  )
}

export default Nav
