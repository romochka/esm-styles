export const Nav = {
  '--nav-accent': $theme.accent,

  // Класс раздела приходит из роутера (cl('Nav', { open }, section)) —
  // компилятор его не видит и не притворяется, что видит: узел открыт,
  // пишем голыми ключами. Опечатка здесь не покраснеет — это честная цена
  // за то, что мы не требуем от компилятора всеведения.
  archive: {
    '--nav-accent': $theme.ink.mild,
  },
  about: {
    '--nav-accent': $theme.ink.faint,
  },

  button: {
    display: 'none',

    wrong: { backgroundColor: 'red' },
  },

  ul: {
    display: 'flex',
    gap: '1.5rem',
    listStyle: 'none',
    margin: 0,
    padding: 0,

    li: {
      a: {
        textDecoration: 'none',
        color: $theme.ink.mild,

        ':hover': {
          color: $theme.ink.strong,
        },

        active: {
          color: $theme.ink.strong,
          borderBottom: '2px solid var(--nav-accent)',
        },
      },
    },
  },

  '@mobile': {
    button: {
      display: 'block',
      background: 'none',
      border: 'none',
      fontSize: '1.4rem',
    },

    ul: {
      display: 'none',
    },

    open: {
      ul: {
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
      },
    },
  },
} satisfies StyleOf<Markup.Nav>
