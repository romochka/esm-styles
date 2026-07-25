// valid style
//
// Экспорт — сам корневой элемент компонента (<article className="Story">).
// Тег корня компилятор знает из разметки, повторять его в стиле незачем.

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

  footer: {
    fontSize: '0.8rem',

    a: {
      textDecoration: 'none',
      color: 'blue',
    },
  },

  urgent: {
    header: {
      h1: { color: 'red' },
    },
  },
}
