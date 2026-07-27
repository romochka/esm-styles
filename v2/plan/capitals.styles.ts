export const Page = {
  H1: {}, // .Page h1 то есть H1 может быть в любом месте

  header: {}, // .Page > header
  main: {
    // .Page > main
    Ol: {}, // вокруг ol может быть что-то еще, поэтому '.Page > main ol'
  },
  footer: {}, // .Page > footer
}
