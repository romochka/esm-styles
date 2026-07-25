// v2/src/demo-entry.tsx
import { renderToStaticMarkup } from "react-dom/server";

// v2/src/cl.ts
function cl(...args) {
  const res = classList(args);
  return res && res.join(" ");
}
function classList(args) {
  const processedClasses = [];
  for (const arg of args) {
    if (!arg) continue;
    if (typeof arg === "object" && !Array.isArray(arg)) {
      for (const [key, value] of Object.entries(arg)) {
        if (value === true) {
          processedClasses.push(key);
        } else if (value && typeof value !== "boolean") {
          processedClasses.push(value);
        }
      }
    } else if (Array.isArray(arg)) {
      const nestedResult = classList(arg);
      if (nestedResult) {
        processedClasses.push(...nestedResult);
      }
    } else {
      if (typeof arg === "boolean") {
        if (arg) processedClasses.push("true");
      } else {
        processedClasses.push(arg);
      }
    }
  }
  return processedClasses.length > 0 ? processedClasses.map(String) : void 0;
}

// v2/dream/components/nav.tsx
import { jsx, jsxs } from "react/jsx-runtime";
var Nav = ({ open, section }) => {
  const somethingWentWrong = true;
  const buttonClassName = somethingWentWrong ? "wrong" : void 0;
  return /* @__PURE__ */ jsxs("nav", { className: cl("Nav", { open }, section), children: [
    /* @__PURE__ */ jsx("button", { "aria-label": "Menu", className: buttonClassName, children: "\u2630" }),
    /* @__PURE__ */ jsxs("ul", { children: [
      /* @__PURE__ */ jsx("li", { children: /* @__PURE__ */ jsx("a", { href: "/", className: "active", children: "Today" }) }),
      /* @__PURE__ */ jsx("li", { children: /* @__PURE__ */ jsx("a", { href: "/archive", children: "Archive" }) }),
      /* @__PURE__ */ jsx("li", { children: /* @__PURE__ */ jsx("a", { href: "/about", children: "About" }) })
    ] })
  ] });
};
var nav_default = Nav;

// v2/dream/app/layout.tsx
import { jsx as jsx2, jsxs as jsxs2 } from "react/jsx-runtime";
var Layout = ({
  children,
  section
}) => {
  return /* @__PURE__ */ jsxs2("body", { className: "Layout", children: [
    /* @__PURE__ */ jsxs2("header", { children: [
      /* @__PURE__ */ jsx2("a", { href: "/", className: "logo", children: "Multiverse Daily" }),
      /* @__PURE__ */ jsx2(nav_default, { section })
    ] }),
    children,
    /* @__PURE__ */ jsx2("footer", { children: /* @__PURE__ */ jsx2("small", { children: "\xA9 2026 Multiverse Daily" }) })
  ] });
};
var layout_default = Layout;

// v2/dream/components/byline.tsx
import { jsx as jsx3, jsxs as jsxs3 } from "react/jsx-runtime";
var Byline = ({ avatar, name, date }) => {
  return /* @__PURE__ */ jsxs3("address", { className: "Byline", children: [
    /* @__PURE__ */ jsx3("img", { src: avatar, alt: "" }),
    /* @__PURE__ */ jsx3("b", { children: name }),
    /* @__PURE__ */ jsx3("time", { children: date })
  ] });
};
var byline_default = Byline;

// v2/dream/components/story.tsx
import { jsx as jsx4, jsxs as jsxs4 } from "react/jsx-runtime";
var Story = ({
  title,
  subtitle,
  snippet,
  image,
  link,
  author,
  compact,
  urgent
}) => {
  return /* @__PURE__ */ jsxs4("article", { className: cl("Story", { compact, urgent }), children: [
    /* @__PURE__ */ jsxs4("header", { children: [
      /* @__PURE__ */ jsx4("h1", { children: title }),
      /* @__PURE__ */ jsx4("p", { children: subtitle })
    ] }),
    /* @__PURE__ */ jsx4(byline_default, { ...author }),
    /* @__PURE__ */ jsxs4("main", { children: [
      /* @__PURE__ */ jsx4("img", { src: image, alt: title }),
      /* @__PURE__ */ jsx4("p", { children: snippet })
    ] }),
    /* @__PURE__ */ jsx4("footer", { children: /* @__PURE__ */ jsx4("a", { href: link, target: "_blank", rel: "noopener noreferrer", children: "Read more" }) })
  ] });
};
var story_default = Story;

// v2/dream/app/page.tsx
import { jsx as jsx5, jsxs as jsxs5 } from "react/jsx-runtime";
var stories = [
  {
    title: "A Door Opens in the Fourteenth Universe",
    subtitle: "Nobody expected it to be unlocked",
    snippet: "The handle turned easily, as if it had been waiting\u2026",
    image: "/img/fourteenth-door.svg",
    link: "/story/fourteenth-door",
    author: {
      avatar: "/img/authors/vera.svg",
      name: "Vera Klimova",
      date: "2026-07-21"
    }
  },
  {
    title: "Cartographers of the Tide",
    subtitle: "Mapping seas that refuse to hold still",
    snippet: "Every morning the coastline is somewhere else\u2026",
    image: "/img/tide.svg",
    link: "/story/tide",
    author: {
      avatar: "/img/authors/milo.svg",
      name: "Milo Ferrant",
      date: "2026-07-19"
    }
  },
  {
    title: "The Library That Borrows Back",
    subtitle: "Return policies of a sentient archive",
    snippet: "It takes one memory per book, and it always chooses well\u2026",
    image: "/img/library.svg",
    link: "/story/library",
    author: {
      avatar: "/img/authors/june.svg",
      name: "June Okafor",
      date: "2026-07-17"
    }
  },
  {
    title: "Weather Report from the Inner Moons",
    subtitle: "Cloudy, with a chance of yesterday",
    snippet: "Forecasters warn that Tuesday may occur twice this week\u2026",
    image: "/img/moons.svg",
    link: "/story/moons",
    author: {
      avatar: "/img/authors/vera.svg",
      name: "Vera Klimova",
      date: "2026-07-15"
    }
  },
  {
    title: "On the Etiquette of Meeting Yourself",
    subtitle: "A field guide for crowded timelines",
    snippet: "Rule one: let the earlier you speak first\u2026",
    image: "/img/etiquette.svg",
    link: "/story/etiquette",
    author: {
      avatar: "/img/authors/milo.svg",
      name: "Milo Ferrant",
      date: "2026-07-12"
    }
  }
];
var HomePage = () => {
  return /* @__PURE__ */ jsxs5("main", { className: "HomePage", children: [
    /* @__PURE__ */ jsx5("h2", { children: "Today" }),
    /* @__PURE__ */ jsx5("section", { className: "feed", children: stories.map((story2, index) => /* @__PURE__ */ jsx5(story_default, { compact: true, urgent: index === 0, ...story2 }, story2.link)) })
  ] });
};
var page_default = HomePage;

// v2/dream/components/gallery.tsx
import { jsx as jsx6, jsxs as jsxs6 } from "react/jsx-runtime";
var Gallery = ({ images: images2, caption }) => {
  return /* @__PURE__ */ jsxs6("figure", { className: "Gallery", children: [
    images2.map((src) => /* @__PURE__ */ jsx6("img", { src, alt: "" }, src)),
    caption && /* @__PURE__ */ jsx6("figcaption", { children: caption })
  ] });
};
var gallery_default = Gallery;

// v2/dream/app/story/[slug]/page.tsx
import { jsx as jsx7, jsxs as jsxs7 } from "react/jsx-runtime";
var story = {
  title: "A Door Opens in the Fourteenth Universe",
  subtitle: "Nobody expected it to be unlocked",
  snippet: "The handle turned easily, as if it had been waiting\u2026",
  image: "/img/fourteenth-door.svg",
  link: "/story/fourteenth-door",
  author: {
    avatar: "/img/authors/vera.svg",
    name: "Vera Klimova",
    date: "2026-07-23"
  }
};
var images = [
  "/img/field-1.svg",
  "/img/field-2.svg",
  "/img/field-3.svg"
];
var related = [
  {
    title: "Cartographers of the Tide",
    subtitle: "Mapping seas that refuse to hold still",
    snippet: "Every morning the coastline is somewhere else\u2026",
    image: "/img/tide.svg",
    link: "/story/tide",
    author: {
      avatar: "/img/authors/milo.svg",
      name: "Milo Ferrant",
      date: "2026-07-19"
    }
  },
  {
    title: "The Library That Borrows Back",
    subtitle: "Return policies of a sentient archive",
    snippet: "It takes one memory per book\u2026",
    image: "/img/library.svg",
    link: "/story/library",
    author: {
      avatar: "/img/authors/june.svg",
      name: "June Okafor",
      date: "2026-07-17"
    }
  }
];
var renderMarkdown = (markdown) => markdown;
var StoryPage = () => {
  return /* @__PURE__ */ jsxs7("main", { className: "StoryPage", children: [
    /* @__PURE__ */ jsx7(story_default, { ...story }),
    /* @__PURE__ */ jsx7("section", { className: "prose", "data-content": true, children: renderMarkdown(story.snippet) }),
    /* @__PURE__ */ jsx7(gallery_default, { images, caption: "Field photos" }),
    /* @__PURE__ */ jsxs7("nav", { className: "related", children: [
      /* @__PURE__ */ jsx7("h3", { children: "Related" }),
      related.map((story2) => /* @__PURE__ */ jsx7(story_default, { compact: true, ...story2 }, story2.link))
    ] })
  ] });
};
var page_default2 = StoryPage;

// v2/dream/app/archive/page.tsx
import { jsx as jsx8, jsxs as jsxs8 } from "react/jsx-runtime";
var years = [
  {
    year: 2026,
    entries: [
      { title: "A Door Opens in the Fourteenth Universe", link: "/story/fourteenth-door", date: "2026-07-21" },
      { title: "Cartographers of the Tide", link: "/story/tide", date: "2026-07-19" },
      { title: "The Library That Borrows Back", link: "/story/library", date: "2026-07-17" },
      { title: "Weather Report from the Inner Moons", link: "/story/moons", date: "2026-07-15" }
    ]
  },
  {
    year: 2025,
    entries: [
      { title: "The Year the Echo Arrived First", link: "/story/echo", date: "2025-11-02" },
      { title: "Notes on Parallel Gardening", link: "/story/gardening", date: "2025-08-14" },
      { title: "Interview with a Retired Constellation", link: "/story/constellation", date: "2025-03-30" }
    ]
  }
];
var ArchivePage = () => {
  return /* @__PURE__ */ jsxs8("main", { className: "ArchivePage", children: [
    /* @__PURE__ */ jsx8("h2", { children: "Archive" }),
    years.map(({ year, entries }) => /* @__PURE__ */ jsxs8("section", { children: [
      /* @__PURE__ */ jsx8("h3", { children: year }),
      /* @__PURE__ */ jsx8("ul", { children: entries.map((entry) => /* @__PURE__ */ jsxs8("li", { children: [
        /* @__PURE__ */ jsx8("a", { href: entry.link, children: entry.title }),
        /* @__PURE__ */ jsx8("time", { children: entry.date })
      ] }, entry.link)) })
    ] }, year))
  ] });
};
var page_default3 = ArchivePage;

// v2/src/demo-entry.tsx
import { jsx as jsx9 } from "react/jsx-runtime";
var pages = {
  "index.html": {
    title: "Multiverse Daily",
    html: () => renderToStaticMarkup(
      /* @__PURE__ */ jsx9(layout_default, { section: "today", children: /* @__PURE__ */ jsx9(page_default, {}) })
    )
  },
  "story.html": {
    title: "A Door Opens in the Fourteenth Universe \u2014 Multiverse Daily",
    html: () => renderToStaticMarkup(
      /* @__PURE__ */ jsx9(layout_default, { section: "story", children: /* @__PURE__ */ jsx9(page_default2, {}) })
    )
  },
  "archive.html": {
    title: "Archive \u2014 Multiverse Daily",
    html: () => renderToStaticMarkup(
      /* @__PURE__ */ jsx9(layout_default, { section: "archive", children: /* @__PURE__ */ jsx9(page_default3, {}) })
    )
  }
};
export {
  pages
};
