/**
 * Every word the room says, as data. `panels.js` is the only thing that reads it —
 * nothing here knows about the DOM, so the copy can be edited without touching markup.
 *
 * The keys are the section ids: they are what `anchors.js` maps onto props, what the
 * dock buttons open, and what `panels.js` builds a sidebar from. Adding a section
 * means adding it in both files.
 *
 * A section marked `screen` is drawn on its own prop instead of in the sidebar.
 *
 * `blocks` is a small tagged union — each entry's `kind` picks the renderer in
 * `panels.js`. Anything it does not recognise is skipped rather than thrown, so a
 * half-written block cannot take the room down.
 */

export const PROFILE = {
  name: 'Arash Goharrostami',
  role: 'Full-Stack Developer',
  blurb:
    'Full-Stack Developer — web, backend and real-time services. 7+ years building ' +
    'scalable products in TypeScript and Node.js. Tehran, Iran.',
  email: 'arash.goharrostami@gmail.com',
};

/** The name the browser saves the CV under; the file itself is `public/cv.pdf`. */
export const CV_FILENAME = 'Arash-Goharrostami-CV.pdf';

/**
 * The CV sheet on the paper tablet (`portfolioPage.js`), word for word as `public/cv.pdf`
 * has it. Its own copy, not drawn from `SECTIONS`: the CV is a short document of its
 * own, and the screens keep their longer write-ups. Change one, change the PDF with it.
 */
export const CV = {
  headline: 'Full-Stack Engineer | TypeScript, Node.js, NestJS | Real-time & Backend Systems | Open to remote',
  contact: [
    'arash.goharrostami@gmail.com',
    'linkedin.com/in/arash-goharrostami',
    'github.com/arash-goharrostami',
    'arash.goharrostami.ir',
  ],
  summary:
    'Full-stack engineer with 7+ years of building software and a decade of hands-on Linux ' +
    'and server work. I build the backend core of marketplaces and real-time products: a ' +
    'booking engine for a villa rental marketplace, live tracking for thousands of school ' +
    'buses and parents on one map, a tamper-proof shareholder voting system, and a search ' +
    'overhaul that halved server resources. Day to day I work in TypeScript with NestJS and ' +
    'Express on Node.js and Bun, MongoDB and PostgreSQL, Docker and Kubernetes, and React or ' +
    'Next.js on the front end. Comfortable owning a product end to end as the sole developer.',
  experience: [
    {
      role: 'Backend Engineer',
      org: 'Jamooj',
      date: 'Jan 2025 – Sep 2026',
      about: 'Villa and short-stay rental marketplace',
      points: [
        'Built the booking core of the marketplace: availability calendars, seasonal pricing and the reservation state machine that governs every booking.',
      ],
    },
    {
      role: 'Senior Software Engineer, Full-stack & Mobile',
      org: 'Senjed',
      date: 'Jan 2024 – Dec 2024',
      about: 'School transportation super app',
      points: [
        'Built live tracking that shows thousands of buses and parents on one shared map in real time.',
        'Designed it for unreliable mobile networks, so bus positions stayed current even when connections dropped.',
        'Worked across both the backend and the mobile app.',
      ],
    },
    {
      role: 'Software Engineer, Full-stack',
      org: 'UniFars',
      date: 'Mar 2023 – Oct 2023',
      about: 'Marketplace platform',
      points: [
        'Introduced Docker, a caching layer and Elasticsearch-powered search, halving server resource usage while making the platform several times faster.',
        'Designed MongoDB schemas, indexes and query patterns for fast search and filtering.',
      ],
    },
    {
      role: 'Software Engineer (Sole Developer)',
      org: 'Choob Khavaran',
      date: 'May 2022 – Jan 2023',
      about: 'Shareholder and elections platform for a national trade guild',
      points: [
        'Built the platform end to end as the only developer, and delivered it to the guild.',
        'Designed an election system that is exact and impossible to game: one vote per share, no double voting, and results anyone can audit.',
      ],
    },
  ],
  projects: [
    { title: 'Chido', desc: 'A floor-plan app that answers "will it fit?": 2D and 3D views of a space, available in 11 languages.' },
    { title: 'VourMaker', desc: 'Virtual walkthroughs so estate agents can show a buyer a villa without leaving the office.' },
    { title: '3D portfolio (arash.goharrostami.ir)', desc: 'An interactive 3D CV in the browser: my real desk, modelled and rendered, where each object opens a section.' },
    { title: 'Chess engine', desc: 'A chess engine in C++ with hot loops hand-rewritten in x86 Assembly and benchmarked.' },
    { title: 'Home lab', desc: 'A DNS resolver written from the wire format up, serving every device on my home network, plus a self-hosted NAS.' },
  ],
  skills: [
    { label: 'Backend', items: 'TypeScript, Node.js, NestJS, Express, Bun, Deno, REST APIs, real-time systems' },
    { label: 'Data & Search', items: 'MongoDB (Mongoose), PostgreSQL, MySQL, Elasticsearch, caching' },
    { label: 'Frontend', items: 'React, Next.js, Angular, JavaScript, HTML, CSS' },
    { label: 'DevOps & Linux', items: 'Docker, Kubernetes, Nginx, Linux, Bash, Git' },
    { label: '3D & Graphics', items: 'three.js, WebGL, GLSL, Blender, glTF / Draco, Vite' },
    { label: 'Mobile & other', items: 'React Native, Swift / SwiftUI, Kotlin, Dart, C, C++, x86 Assembly, Python, Java, PHP (Laravel)' },
  ],
  education: 'Bachelor of Computer Engineering, 2021  |  English (professional), Persian (native)',
};

/**
 * The top of the pad: how the site works, one line each, as they would be jotted. Kept
 * short — `jots` in `screen.js` sets each on one row and does not wrap.
 */
const GUIDE = [
  'click anything on the desk: most of it does something',
  'drag to look around, scroll to zoom',
  'tap a row below to jump there',
  'click off what you\'re reading, or Esc, to step back',
];

/**
 * The site on the pad, as boxes (`checklist` in `screen.js`), each ticked once the
 * visitor has seen it (`seen.js`), with the share seen in each group's label: the CV's
 * own sections first, then the room's extras. An `id` is the section key `index.js`
 * opens, or the name the prop's own module marks it by.
 */
const CHECKLIST = [
  { group: 'main', progress: true, items: [
    { id: 'about', text: 'the summary, in TextEdit on the tall display' },
    { id: 'experience', text: 'experience & projects, in Notes on the big display' },
    { id: 'skills', text: 'my stack, in Shortcuts on the MacBook' },
    { id: 'resume', text: 'the CV on the paper tablet' },
    { id: 'education', text: 'education & references on the wall frames' },
    { id: 'contact', text: 'get in touch, on the iPhone' },
  ] },
  { group: 'secondary', progress: true, items: [
    { id: 'chess', text: 'a game of chess against Stockfish' },
    { id: 'story', text: 'the mural on the back wall' },
    { id: 'guitar', text: 'play the guitar' },
    { id: 'rubik', text: 'play with the Rubik\'s cube' },
    { id: 'magazine', text: 'leaf through the magazine' },
    { id: 'music', text: 'music on the iPhone' },
    { id: 'theme', text: 'light ↔ dark' },
  ] },
];

/**
 * The guide as jotted lines, none struck through, each with a little hand of its own:
 * how far it drifts in from the margin and how it leans. Decided once, here, when the
 * module loads — the page is measured and painted in separate passes, and both have to
 * see the same lines.
 */
function jots() {
  return GUIDE.map((text) => ({ text, done: false, indent: Math.random(), slant: Math.random() * 2 - 1 }));
}

export const SECTIONS = {
  about: {
    // Read off the portrait display's own screen rather than the sidebar — see
    // `screen.js`. The others follow one at a time.
    screen: true,
    // And drawn there as a window rather than as a page: `textEditApp.js` sets the copy
    // below as a document in TextEdit, title bar, format toolbar and ruler included.
    app: 'textEdit',
    // No bigger on a phone: this display is already tall and narrow, and is read from
    // close enough that the room's own sizes hold. See `NARROW_TYPE` in `screen.js`.
    narrowType: 1,
    eyebrow: 'About',
    title: 'Summary',
    blocks: [
      {
        kind: 'intro',
        text:
          'Full-stack developer — TypeScript and Node.js, backend and real-time ' +
          'systems — with a decade of Linux and server work underneath.',
      },
      {
        kind: 'text',
        paragraphs: [
          'I came to programming from the systems side: years of building and running Linux servers led to C, C++ and Assembly to understand what the machine was doing, and from there to the web. It left me with a habit of reading a system rather than guessing at it.',
          'For the last six years that has meant TypeScript — APIs, real-time services and the clients on top of them, from schema to deployment. What I care about most is code a team can pick up, and errors that surface before a user ever sees them.',
        ],
      },
      {
        kind: 'stats',
        cells: [
          { label: 'Experience', value: '7+ years' },
          { label: 'Based in', value: 'Tehran, IR' },
          { label: 'Focus', value: 'TypeScript' },
          { label: 'Status', value: 'Open', accent: true },
        ],
      },
    ],
  },

  experience: {
    // Read off the main display's own screen rather than the sidebar — see `screen.js`.
    screen: true,
    // And drawn there as a window rather than as a page: `notesApp.js` puts a row per
    // role and per project down a sidebar, and shows the one that is clicked. The
    // blocks below are what it builds that list from — a `timeline` item is a note, a
    // `cards` item is a note, and the `heading` between them names the second group.
    app: 'notes',
    // The XDR is the biggest screen in the room and is read from a step back; a touch
    // under the portrait display's sizes keeps a four-role page from running long.
    screenScale: 0.5,
    eyebrow: 'Experience',
    title: 'Experience & projects',
    blocks: [
      {
        kind: 'timeline',
        items: [
          {
            date: 'Jan 2025 — Sep 2026',
            role: 'Backend Engineer',
            org: 'Jamooj — villa and short-stay rental marketplace',
            desc:
              'Iran-wide marketplace for villas, suites and apartments: guests search by ' +
              'destination, dates and party size, and hosts list, price and manage their ' +
              'own properties. The backend is a set of services — the original Laravel ' +
              'application and a NestJS service on PostgreSQL, plus a small Express ' +
              'service for chat and support on MongoDB — calling each other over ' +
              'RabbitMQ, with Redis as the cache layer and Nginx balancing traffic across ' +
              'two servers. I owned booking and search, and the performance work that ' +
              'let it grow past 50,000 registered users.',
            tags: [
              { name: 'NestJS', icon: 'nestjs' },
              { name: 'TypeScript', icon: 'typescript' },
              { name: 'Laravel', icon: 'laravel' },
              { name: 'PHP', icon: 'php' },
              { name: 'Express', icon: 'express' },
              { name: 'JavaScript', icon: 'javascript' },
              { name: 'PostgreSQL', icon: 'postgresql' },
              { name: 'MongoDB', icon: 'mongodb' },
              { name: 'RabbitMQ', icon: 'rabbitmq' },
              { name: 'Redis', icon: 'redis' },
              { name: 'Nginx', icon: 'nginx' },
              { name: 'Docker', icon: 'docker' },
            ],
            points: [
              'Booking core: availability calendars, seasonal pricing and the reservation state machine.',
              'Listing search by destination, dates, capacity and type on purpose-built PostgreSQL indexes.',
              'Services split by domain and wired over RabbitMQ; chat and support on their own Express service.',
              'Redis caching and query work: API response time down 65%, query latency down 40%.',
              'Nginx in front of two servers for load balancing and failover; infrastructure cost down 30%.',
            ],
          },
          {
            date: 'Jan 2024 — Dec 2024',
            role: 'Senior Software Engineer — Full-stack & Mobile',
            org: 'Senjed — school transportation super app',
            desc:
              'A nationwide platform for school transport with three sides — drivers, ' +
              'parents and the transport companies — built around one thing: a parent ' +
              'watching their child\'s bus move on a map, live. I was the team\'s senior ' +
              'engineer: I built the real-time backbone, the company app end to end, and ' +
              '60–70% of the driver and parent apps — and, as the only one with a Mac, ' +
              'every iOS build shipped through me.',
            tags: [
              { name: 'Express', icon: 'express' },
              { name: 'JavaScript', icon: 'javascript' },
              { name: 'React', icon: 'react' },
              { name: 'TypeScript', icon: 'typescript' },
              { name: 'RabbitMQ', icon: 'rabbitmq' },
              { name: 'Microservices', icon: 'microservices' },
              { name: 'Socket.io', icon: 'socket-io' },
              { name: 'React Native', icon: 'react-native' },
              { name: 'Kubernetes', icon: 'kubernetes' },
              { name: 'Docker', icon: 'docker' },
            ],
            points: [
              'The hard part — live tracking. Thousands of buses and parents on one map at once, on mobile networks that drop, without the position ever going stale.',
              'How — learned Socket.io properly and built the tracking channel in Express until it held; then put RabbitMQ behind it and split it into services so the socket layer could never be the thing that fell over.',
              'Result — a nationwide user base on live tracking: 10,000+ concurrent WebSockets and 1M+ events a day, deployed and scaled on Kubernetes.',
              'Three apps on one API: company (all mine), driver and parent (60–70%); React + TypeScript dashboard for routes, drivers, students and live buses.',
            ],
          },
          {
            date: 'Mar 2023 — Oct 2023',
            role: 'Software Engineer — Full-stack',
            org: 'UniFars — marketplace platform',
            desc:
              'A general classifieds marketplace with categories, listings and search. I ' +
              'shaped the data model and the REST API around fast listing search, built ' +
              'the responsive frontend features and set up the Docker-based release pipeline.',
            tags: [
              { name: 'Node.js', icon: 'nodejs' },
              { name: 'MongoDB', icon: 'mongodb' },
              { name: 'React', icon: 'react' },
              { name: 'Docker', icon: 'docker' },
            ],
            points: [
              'MongoDB schemas, indexes and query patterns for fast search and filtering.',
              'REST APIs for users, listings, categories, search and marketplace workflows.',
              'Responsive frontend features and Docker-based CI/CD releases.',
            ],
          },
          {
            date: 'May 2022 — Jan 2023',
            role: 'Software Engineer — sole developer',
            org: 'Choob Khavaran — shareholder & elections platform for Iran\'s wood merchants\' guild',
            desc:
              'The company behind Iran\'s wood merchants\' guild needed one place for its ' +
              'shareholders, owners and factories: who holds what, transfers and sales of ' +
              'shares, proxies, auctions — and its internal elections. I built the whole ' +
              'thing alone, NestJS on the backend and Next.js on the front.',
            tags: [
              { name: 'NestJS', icon: 'nestjs' },
              { name: 'TypeScript', icon: 'typescript' },
              { name: 'Next.js', icon: 'nextjs' },
              { name: 'PostgreSQL', icon: 'postgresql' },
            ],
            points: [
              'The hard part — the vote. An internal election among shareholders has to be exact and impossible to game: one vote per share, nobody voting twice, a result anyone can audit.',
              'How — votes written as an append-only record under database transactions, eligibility and weight resolved from the share register at the moment the ballot opens, and every action logged so a tally can be re-run from the raw votes.',
              'Result — in production today, running as the guild\'s CRM: every member, share, proxy and election lives in it.',
              'Full dashboard: shareholder and owner registers, factory profiles, share transfer and sale, proxies, auctions.',
            ],
          },
        ],
      },
      { kind: 'heading', text: 'Personal projects' },
      {
        kind: 'cards',
        items: [
          {
            meta: 'Side project · 360° tours · 2019–2021',
            title: 'VTourMaker',
            tags: [
              { name: 'Laravel', icon: 'laravel' },
              { name: 'PHP', icon: 'php' },
              { name: 'React', icon: 'react' },
              { name: 'TypeScript', icon: 'typescript' },
            ],
            desc:
              'A friend and I wanted estate agents to walk a buyer through a villa without ' +
              'leaving the shop. We had no 360° camera, so we teamed up with someone who ' +
              'did, shot the houses ourselves and built the tool: the whole backend in ' +
              'Laravel, and about half the React + TypeScript front alongside a friend ' +
              'who was new to TS.',
            points: [
              'The hard part — the panoramas. Storing and serving the 360° images was its own problem on the backend, and the viewer library we picked was good but not good enough.',
              'How — wrote our own panorama viewer from scratch: projection, navigation between rooms, and the loading it needed to feel instant.',
              'Result — sold as a package to several villa-rental owners and a hotel for showing its rooms; what began as a tool for estate agents became a feature for villa rentals.',
            ],
          },
          {
            meta: 'Side project · this room',
            title: 'The room you are standing in',
            tags: [
              { name: 'three.js', icon: 'three-js' },
              { name: 'WebGL', icon: 'webgl' },
              { name: 'Vite', icon: 'vite' },
              { name: 'Blender', icon: 'blender' },
            ],
            desc:
              'A CV nobody has to scroll: my actual desk, modelled and rendered in the ' +
              'browser, where the props are the sections and the screens draw their own ' +
              'pages. Built to find out how far a résumé can go before it stops being one.',
            points: [
              'Click any prop and the camera flies to it; its screen or sheet opens the section.',
              'The monitors render live canvas pages — the CV, a notes app, a terminal.',
              '40 models re-cut and Draco-compressed to a 6 MB room; loads in parallel.',
              'Cached shadows, an idle frame cap and a phone layout keep it smooth on mobile.',
              'A mirror-cube loading screen you can scramble and solve by hand.',
            ],
          },
          {
            meta: 'Side project · low level',
            title: 'Chess engine',
            tags: [
              { name: 'C++', icon: 'c-plus-plus' },
              { name: 'Assembly', icon: 'assembly' },
            ],
            desc:
              'Written to see what the compiler was doing for me: a full engine in C++, ' +
              'then the hot loops torn out and rewritten by hand in x86 Assembly, timed ' +
              'against the code they replaced.',
            points: [
              'Bitboard board state with legal move generation, castling, en passant, promotion.',
              'Alpha-beta search with move ordering, iterative deepening and a transposition table.',
              'Popcount, bit scans and the evaluation loop in Assembly, benchmarked side by side.',
              'Plays from the terminal, against itself or a person, with a perft suite to prove the rules.',
            ],
          },
          {
            meta: 'Side project · networking',
            title: 'Home DNS resolver',
            tags: [
              { name: 'Python', icon: 'python' },
              { name: 'Linux', icon: 'linux' },
            ],
            desc:
              'My own DNS server, from the wire format up, sitting in front of every ' +
              'device in the house. The reason none of them has seen a Spotify or ' +
              'YouTube ad in years.',
            points: [
              'Parses and answers raw DNS packets; caches by TTL; forwards what it does not know.',
              'Network-wide blocklists — ads, trackers, telemetry — kept per device or per network.',
              'Ad-free Spotify and YouTube on phones, TVs and laptops with nothing installed on them.',
              'Local names for the machines on the LAN, and a query log to see who talks to whom.',
            ],
          },
          {
            meta: 'Side project · hardware',
            title: 'Hand-built keyboard',
            tags: [
              { name: 'C', icon: 'c' },
              { name: 'Git', icon: 'git' },
            ],
            desc:
              'When my keyboard died I built the replacement instead of buying one: a ' +
              'hand-wired board on a microcontroller, with the open-source firmware forked ' +
              'and edited into the layout I actually type on. This page was written on it.',
            points: [
              'Firmware edited to its own matrix, pinout and key layout.',
              'Layers for symbols, navigation and media under the home row; a dedicated Farsi layer.',
              'Macros and tap-hold keys for the shortcuts I hit a hundred times a day.',
              'Flashed and re-flashed from a single make target as the layout evolved.',
            ],
          },
          {
            meta: 'Side project · self-hosting',
            title: 'Home storage server',
            tags: [
              { name: 'Linux', icon: 'linux' },
              { name: 'Docker', icon: 'docker' },
              { name: 'Bash', icon: 'bash' },
            ],
            desc:
              'A personal NAS on the local network — a Linux box that every device in the ' +
              'house sees as its own drive, and where the rest of these projects live.',
            points: [
              'Shared storage over SMB and NFS for Macs, phones, the TV and the printer.',
              'Media, backups and the DNS resolver each in their own container.',
              'Scheduled snapshot backups with retention, restorable file by file.',
              'Reachable only on the LAN; nothing forwarded to the internet.',
            ],
          },
        ],
      },
      {
        kind: 'footnote',
        text:
          'Also: web and admin platforms in React and Next.js, native iOS in Swift and ' +
          'SwiftUI, cross-platform apps in React Native — and a habit of fixing what is ' +
          'in front of me, from ad-free streaming to the network the house runs on.',
      },
    ],
  },

  skills: {
    // Read off the MacBook's own screen rather than the sidebar — see `screen.js` —
    // and drawn there as a Shortcuts window: groups down the sidebar, the selected
    // group's skills as tiles (`stackApp.js`). The `intro` below is for the printed
    // CV and the sidebar; the window shows the groups and the footnote.
    screen: true,
    app: 'shortcuts',
    // Right to the lit panel's edge — the lid's glass ends there — with the corners
    // rounded like the Mac's own.
    screenInset: 0,
    screenRadius: 0.028,
    // The lid is a small panel read from a stride back — the portrait display's type
    // sizes land on it far too big. See `flow()` in `screen.js`.
    screenScale: 0.46,
    // Half the monitor's size, so a canvas the monitor's size drew and uploaded twice
    // the pixels the lid shows on every scroll step. See `paint()` in `screen.js`.
    screenDensity: 0.7,
    eyebrow: 'Stack',
    title: 'Technical skills',
    blocks: [
      {
        kind: 'intro',
        // One line, not a paragraph: the laptop's panel is short, and the groups are
        // what the section is for.
        text: 'Linux and containers underneath, TypeScript across the stack, and three.js and Blender for the room you are in.',
      },
      {
        // Each group is a card on the lid (`skills()` in `screen.js`): `icon` is the mark
        // ahead of its title (from `public/skillsIcon/`, like a tag's), `note` the one
        // line under it.
        kind: 'skills',
        groups: [
          {
            title: 'Systems & DevOps',
            // Under the group's tiles in the Shortcuts window (`stackApp.js`).
            footer: 'Certified LPIC-3 (Linux Professional Institute) · production clusters on Kubernetes since 2021.',
            icon: 'system-and-devops',
            note: 'Servers, clusters, the shell',
            // A tag with an `icon` carries the glyph of that name from `public/skillsIcon/`
            // on its chip; a plain string is the word alone.
            tags: [
              {
                name: 'Linux',
                icon: 'linux',
                desc: 'The operating system under nearly every server — the shell, the filesystem, the services.',
              },
              {
                name: 'Kubernetes',
                icon: 'kubernetes',
                desc: 'Container orchestration — schedules, scales and heals services across a cluster.',
              },
              {
                name: 'Docker',
                icon: 'docker',
                desc: 'Packages an app and its dependencies into one image that runs the same everywhere.',
              },
              {
                name: 'Nginx',
                icon: 'nginx',
                desc: 'Web server and reverse proxy — TLS, static files and routing in front of app servers.',
              },
              {
                name: 'Apache',
                icon: 'apache',
                desc: 'The long-standing HTTP server; virtual hosts, modules and .htaccess rules.',
              },
              {
                name: 'Bash',
                icon: 'bash',
                desc: 'The Unix shell — scripting, pipes and the glue between tools on a server.',
              },
              {
                name: 'Git',
                icon: 'git',
                desc: 'Version control — branches, history and the workflow every team builds on.',
              },
            ],
          },
          {
            title: '3D & Graphics',
            // Under the group's tiles in the Shortcuts window (`stackApp.js`).
            footer: 'This whole room is the sample: modelled in Blender, shipped as Draco-compressed glTF, rendered in three.js.',
            icon: 'graphics',
            note: 'This room, and how it was built',
            tags: [
              {
                name: 'three.js',
                icon: 'three-js',
                desc: 'A JavaScript library over WebGL for 3D scenes in the browser — this room is one.',
              },
              {
                name: 'WebGL',
                icon: 'webgl',
                desc: 'The browser’s GPU API — what three.js draws with, and what runs on every device.',
              },
              {
                name: 'GLSL',
                icon: 'glsl',
                desc: 'The shading language — small programs on the GPU that decide how a surface looks.',
              },
              {
                name: 'Blender',
                icon: 'blender',
                desc: 'Open-source 3D suite — modelling, materials and baking the props this room is built from.',
              },
              {
                name: 'glTF / Draco',
                icon: 'glft',
                desc: 'The web’s 3D file format, with Draco compressing its geometry for faster loads.',
              },
              {
                name: 'Vite',
                icon: 'vite',
                desc: 'Build tool and dev server — instant reloads in development, bundled output for production.',
              },
            ],
          },
          {
            title: 'Backend',
            // Under the group's tiles in the Shortcuts window (`stackApp.js`).
            footer: 'Services in NestJS and Express behind Nginx, on Node.js, Bun and Deno — REST, WebSockets and queues.',
            icon: 'backend',
            note: 'Services, APIs, real-time',
            tags: [
              {
                name: 'Node.js',
                icon: 'nodejs',
                desc: 'JavaScript on the server — the runtime under most of the backends here.',
              },
              {
                name: 'Deno',
                icon: 'deno',
                desc: 'A newer JavaScript runtime — TypeScript built in, secure by default.',
              },
              {
                name: 'Bun',
                icon: 'bun',
                desc: 'A fast all-in-one JavaScript runtime, bundler and package manager.',
              },
              {
                name: 'Express',
                icon: 'express',
                desc: 'The minimal Node.js web framework — routes, middleware, nothing in the way.',
              },
              {
                name: 'NestJS',
                icon: 'nestjs',
                desc: 'A structured Node.js framework — modules, dependency injection, TypeScript first.',
              },
              {
                name: 'npm',
                icon: 'npm',
                desc: 'The default package manager for Node.js and the registry behind it.',
              },
              {
                name: 'yarn',
                icon: 'yarn',
                desc: 'An alternative package manager — workspaces, deterministic installs.',
              },
            ],
          },
          {
            title: 'Frontend',
            // Under the group's tiles in the Shortcuts window (`stackApp.js`).
            footer: 'Web and admin platforms in React and Next.js, with Angular where the team already had it.',
            icon: 'frontend',
            note: 'Web and admin platforms',
            tags: [
              {
                name: 'TypeScript',
                icon: 'typescript',
                desc: 'JavaScript with types — catches mistakes before they run, across the whole stack.',
              },
              {
                name: 'JavaScript',
                icon: 'javascript',
                desc: 'The language of the browser, and with Node.js of the server too.',
              },
              {
                name: 'React',
                icon: 'react',
                desc: 'The UI library — components, state and the ecosystem most web apps are built on.',
              },
              {
                name: 'Next.js',
                icon: 'nextjs',
                desc: 'The React framework — server rendering, routing and APIs in one project.',
              },
              {
                name: 'Angular',
                icon: 'angular',
                desc: 'Google’s full application framework — TypeScript, DI and RxJS built in.',
              },
              {
                name: 'HTML',
                icon: 'html',
                desc: 'The structure of every page — semantics, accessibility and forms.',
              },
              {
                name: 'CSS',
                icon: 'css',
                desc: 'How a page looks — layout, motion and responsive design.',
              },
            ],
          },
          {
            title: 'Application',
            // Under the group's tiles in the Shortcuts window (`stackApp.js`).
            footer: 'Native iOS in Swift and SwiftUI, Android in Kotlin, cross-platform in Dart and React Native — side interests next to the web work.',
            icon: 'application',
            note: 'Native and cross-platform',
            tags: [
              {
                name: 'Swift',
                icon: 'swift',
                desc: 'Apple’s language for iOS and macOS — safe, fast and expressive.',
              },
              {
                name: 'SwiftUI',
                icon: 'swift-ui',
                desc: 'Apple’s declarative UI framework — views as a function of state.',
              },
              {
                name: 'Kotlin',
                icon: 'kotlin',
                desc: 'The modern language for Android — concise, null-safe, JVM-compatible.',
              },
              {
                name: 'Java',
                icon: 'java',
                desc: 'The JVM workhorse — Android before Kotlin, and plenty of backends still.',
              },
              {
                name: 'Dart',
                icon: 'dart',
                desc: 'The language behind Flutter — one codebase for iOS, Android and web.',
              },
              {
                name: 'React Native',
                icon: 'react-native',
                desc: 'React for iOS and Android — one JavaScript codebase driving native views.',
              },
            ],
          },
          {
            title: 'Databases',
            // Under the group's tiles in the Shortcuts window (`stackApp.js`).
            footer: 'PostgreSQL and MySQL for the relational work, MongoDB with Mongoose where the data is documents.',
            icon: 'databases',
            note: 'Relational and document stores',
            tags: [
              {
                name: 'PostgreSQL',
                icon: 'postgresql',
                desc: 'The relational database of choice — strict, extensible and reliable.',
              },
              {
                name: 'MySQL',
                icon: 'mysql',
                desc: 'The widely deployed relational database — fast reads, familiar SQL.',
              },
              {
                name: 'SQL',
                icon: 'sql',
                desc: 'The query language — joins, indexes and schemas across every relational store.',
              },
              {
                name: 'MongoDB',
                icon: 'mongodb',
                desc: 'Document database — flexible JSON-like records, horizontal scaling.',
              },
              {
                name: 'Mongoose',
                icon: 'mongoose',
                desc: 'Schemas and models for MongoDB in Node.js — validation and queries with structure.',
              },
              {
                name: 'NoSQL',
                icon: 'nosql',
                desc: 'Non-relational stores — documents, key-value and graphs, chosen by the data’s shape.',
              },
            ],
          },
          {
            title: 'Languages',
            // Under the group's tiles in the Shortcuts window (`stackApp.js`).
            footer: 'B.Sc. Computer Engineering — C, C++ and Assembly from the degree; the rest learnt for the fun of it. Full-stack web is the day job.',
            icon: 'languages',
            note: 'Down to the metal',
            tags: [
              {
                name: 'TypeScript',
                icon: 'typescript',
                desc: 'The day job — typed JavaScript for backends and clients that have to stay correct as they grow.',
              },
              {
                name: 'JavaScript',
                icon: 'javascript',
                desc: 'The language of the browser and of Node — what everything on the web ends up running as.',
              },
              {
                name: 'C',
                icon: 'c',
                desc: 'The systems language — memory, pointers and what every OS is written in.',
              },
              {
                name: 'C++',
                icon: 'c-plus-plus',
                desc: 'C with classes and templates — performance-critical code and engines.',
              },
              {
                name: 'Assembly',
                icon: 'assembly',
                desc: 'Instructions the CPU runs directly — how a program actually executes.',
              },
              {
                name: 'Python',
                icon: 'python',
                desc: 'Scripting, tooling and data — the quick, readable language for getting things done.',
              },
              {
                name: 'PHP',
                icon: 'php',
                desc: 'The web’s server-side language — still running most of it.',
              },
              {
                name: 'Laravel',
                icon: 'laravel',
                desc: 'The PHP framework — elegant routing, ORM and everything a web app needs.',
              },
            ],
          },
        ],
      },
      {
        kind: 'footnote',
        text: 'Certified LPIC-3 (Linux Professional Institute) · B.Sc. Computer Engineering.',
      },
    ],
  },

  story: {
    // The story of the site, written on the back wall's outer face (`wallStory.js`).
    // Read on the wall itself: no panel, nothing to scroll — the camera flies up to the
    // mural and the chalk is the copy. Not in the menu; it is found by walking round.
    onProp: true,
    propMode: 'mural',
    // Read from outside the room, so closing it returns to the wide shot it was found
    // from rather than to the desk (see `open()` in `index.js`).
    outside: true,
    eyebrow: 'About',
    title: 'About this place',
    blocks: [],
  },

  education: {
    // Read on the prop, not beside it: the prints on the wall are the section, so no
    // sidebar is built for it (see `panels.js`) and the camera fills the viewport with
    // the composition instead of shifting it clear of a panel. Unlike `screen`, this
    // does not route the section through `screen.js` — there is no canvas to paint,
    // scroll or rewind, only pictures already hanging in the room.
    onProp: true,
    // Which module reads it: the prints are looked at one at a time (`wallFrameFocus.js`).
    propMode: 'frames',
    eyebrow: 'Education',
    // The references hang here too: the letter of recommendation is one of the prints
    // (`wallFrames.js`), read the way the certificate is.
    title: 'Education & references',
    blocks: [
      {
        kind: 'cards',
        items: [
          {
            meta: '2021',
            title: 'Bachelor of Computer Engineering',
            desc: 'Islamic Azad University — Tehran, Iran',
          },
        ],
      },
      {
        kind: 'skills',
        groups: [{ title: 'Languages', tags: ['Persian — native', 'English — professional'] }],
      },
    ],
  },

  magazine: {
    onProp: true,
    propMode: 'magazine',
    title: 'Magazine',
    blocks: [],
  },

  blog: {
    // Read off the iPad's own glass rather than the sidebar — see `screen.js`, whose
    // `slabFace` is what finds it: the model has no lit panel, so the tablet is read as
    // the flat slab it is.
    screen: true,
    // Handwritten — Caveat, from `public/fonts/`; `screen.js` loads it on first paint.
    // A script face sets small for its size; at 1.2 it filled the glass, at 0.95 only
    // half the notes showed; at 0.75 the pad reads as a page of notes.
    font: 'Caveat',
    screenScale: 0.75,
    // The same size on a phone: the pad is written at a size chosen to fill the glass,
    // and re-setting it larger there breaks the page. See `NARROW_TYPE` in `screen.js`.
    narrowType: 1,
    screenInset: 0.012,
    // The glass has rounded corners; the page is clipped to them (fraction of its width).
    screenRadius: 0.05,
    // White ruled paper in a blue pen, under an iPad's status bar and Notes tool row, in
    // either theme — see `PAPER` and `drawChrome()`.
    paper: true,
    // And Calculator in Slide Over on top of it, always on, which works — see
    // `calculator.js`.
    calculator: true,
    eyebrow: 'This room',
    title: 'How this room works',
    blocks: [
      // How to get about, jotted on the pad. See `GUIDE` and `jots()` above.
      { kind: 'jots', items: jots() },
      // The main parts, ticked as the visitor sees them. Repainted on each new one by
      // `index.js` (`onSeen`).
      { kind: 'checklist', groups: CHECKLIST },
    ],
  },

  resume: {
    // Read on the prop, like `contact`: the sheet on the paper tablet *is* the CV — one
    // A4 page drawn from this same file by `portfolioPage.js` — so there is nothing to
    // put beside it. A click on the page asks whether to download it as a PDF; see
    // `sheetPrompt.js`.
    onProp: true,
    propMode: 'sheet',
    eyebrow: 'Document',
    title: 'Curriculum vitae',
    blocks: [],
  },

  chess: {
    // Played on the prop: the set on the desk is the section, and the game is the
    // content — see `chess/game.js`. Nothing to put beside it but the small card the
    // game shows itself.
    onProp: true,
    propMode: 'chess',
    eyebrow: 'Break',
    title: 'A game of chess',
    blocks: [],
  },

  contact: {
    // Read on the prop, like `education` below: the iPhone *is* this section. The camera
    // goes down onto its screen and the app icons already modelled there are the links —
    // see `phoneApps.js` for which tile opens what. There was a sidebar here once, with
    // the same addresses as link rows and a form that composed a mail; the phone carries
    // both now, and a panel beside it would only take back the half of the viewport the
    // screen is being read in.
    onProp: true,
    propMode: 'apps',
    eyebrow: 'Contact',
    title: 'Get in touch',
    blocks: [],
  },
};
