// style with general warning — жёлтое на имени экспорта

export const Story = {
  // жёлтое на «Story»: в разметке есть footer > a, для них нет ни одного
  // правила. Покрытие — обратная сторона зрячести: компилятор знает
  // не только то, что написано, но и то, чего не написано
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
}
