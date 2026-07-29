// style with warning — жёлтое
//
// Любое утверждение о разметке жёлтое, потому что оно всегда звучит
// «насколько я её увидел». И цена другая: лишний ключ — это мёртвое
// правило, а не поломка.

export const Story = {
  display: 'flex',
  flexDirection: 'column',
  gap: '1rem',

  header: {
    h1: {
      fontSize: '2rem',
    },
    p: {
      fontStyle: 'italic',
    },
  },

  main: {
    img: {
      width: '100%',
      height: 'auto',
      objectFit: 'cover',
    },
  },

  aside: {
    // жёлтое: в разметке Story нет aside. Компилятор выпустит то, что
    // написано (article.Story > aside), — глубину он восстанавливает
    // только по скелету, а гадать не станет
    width: '25%',
  },

  footer: {
    fontSize: '0.8rem',

    a: {
      textDecoration: 'none',
      color: 'blue',
    },
  },
}
