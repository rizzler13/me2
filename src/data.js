// Single source of truth for everything the game (and the dossier) says.

export const SUBJECT = {
  name: 'Chinmayi K R',
  handle: 'rizzler13',
  role: 'Software Development Engineer & AI/ML Engineer',
  bio: 'I work across software engineering and machine learning, from porting diffusion models to Apple Silicon with MLX, to building high-throughput ingestion pipelines in Go, real-time voice agents over WebSockets, and distributed cloud simulators.',
  email: 'chinmayikr5@gmail.com',
  links: [
    { label: 'GitHub', href: 'https://github.com/rizzler13' },
    { label: 'X / Twitter', href: 'https://x.com/realrizzler13' },
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/chinmayi-kr' },
  ],
  upstream: [
    { label: 'element-web #34427', href: 'https://github.com/element-hq/element-web/pull/34427' },
    { label: 'aslprep #649', href: 'https://github.com/PennLINC/aslprep/pull/649' },
  ],
  writing: [
    {
      title: 'The Diffusion Revolt, LLaDA and Masked Diffusion Language Models',
      href: 'https://diffusiononmlx.netlify.app/',
      date: 'May 2026',
      summary: "An exploration of non-autoregressive masked diffusion models for text generation and porting them to Apple Silicon using Apple's MLX framework.",
    },
  ],
};

// The vault code is what they do. One letter per build.
export const VAULT_CODE = 'SHIPS';

export const BUILDS = [
  {
    id: 'saraswati', name: 'saraswati', place: 'the radar station', slot: 0,
    tagline: 'a radar for AI research.',
    desc: 'Tracks, aggregates, and ranks trending AI papers across arXiv, Hugging Face trending and GitHub star velocity, with an agent to talk any paper through. Async Go ingestion pipeline and vLLM summarization.',
    stack: ['TypeScript', 'Go', 'vLLM', 'Redis', 'AWS', 'Docker'],
    live: 'https://saraswati-eight.vercel.app/', source: 'https://github.com/rizzler13/saraswati',
    image: '/img/sarasvg.svg',
    trait: 'reads the papers everyone else skims. built a radar so nothing slips past.',
    puzzle: 'radar',
  },
  {
    id: 'vak', name: 'vāk', place: 'the radio tower', slot: 1,
    tagline: 'a voice agent you talk your day through.',
    desc: 'A real-time voice agent that catches what you committed to, plans it into the time you actually have, and nudges you when things slip. Streaming audio over WebSockets, in English, Hindi, and the mix of both.',
    stack: ['Python', 'WebSockets', 'Streaming Audio'],
    live: 'https://d3bxrzk8mr4zou.cloudfront.net/', source: 'https://github.com/rizzler13/vak',
    image: '/img/vaksvg.svg',
    trait: 'builds for real time. low latency, english, hindi, and both at once.',
    puzzle: 'radio',
  },
  {
    id: 'mlxd', name: 'mlx-d', place: 'the silicon lab', slot: 2,
    tagline: 'masked diffusion LMs, local, on apple silicon.',
    desc: 'LLaDA, a masked diffusion language model, ported to Apple Silicon with MLX. No left-to-right decoding, no KV cache, no PyTorch runtime: generation runs on unified memory.',
    stack: ['Python', 'Apple MLX', 'Diffusion Transformers', 'Metal'],
    live: 'https://diffusiononmlx.netlify.app/', source: 'https://github.com/rizzler13/mlx-d',
    liveLabel: 'read the write-up',
    image: '/img/domsvg.svg',
    trait: 'runs models locally. reads the paper, then ports it.',
    puzzle: 'diffusion',
  },
  {
    id: 'waypoint', name: 'waypoint', place: 'the server yard', slot: 3,
    tagline: 'a cloud infrastructure simulator.',
    desc: 'Interactive cloud infrastructure simulator and learning platform. Walk through a live-evolving architecture diagram simulating distributed topologies, traffic surges, and failover states.',
    stack: ['Next.js', 'React Flow', 'MDX', 'TailwindCSS'],
    live: 'https://d30924xgb9fh2u.cloudfront.net/', source: 'https://github.com/rizzler13/waypoint',
    image: '/img/cloudsvg.svg',
    trait: 'thinks in distributed systems. breaks things on purpose to see how they fail.',
    puzzle: 'failover',
  },
  {
    id: 'aslqc', name: 'asl qc', place: 'the scan lab', slot: 4,
    tagline: 'quality control for brain MRI.',
    desc: 'Automated quality control tooling and pipeline analytics for Arterial Spin Labeling (ASL) MRI data in neurological research.',
    stack: ['Python', 'NumPy', 'Signal Processing'],
    live: null, source: 'https://github.com/rizzler13/asl-qc',
    image: '/img/mrisvg.svg',
    trait: 'has worked on real neuroimaging pipelines, and contributed upstream to aslprep.',
    puzzle: 'scan',
  },
];

export const INTEL = [
  {
    id: 'isro', name: 'isro hackathon', place: 'the moon plaza',
    title: 'National Finalist — ISRO Hackathon (2024)',
    desc: 'Engineered a 3D terrain visualization engine and telemetry data processing pipeline for Chandrayaan-2 lunar orbiter datasets.',
    trait: 'national finalist, isro hackathon 2024. rendered the moon from chandrayaan-2 data.',
  },
  {
    id: 'naxxatra', name: 'naxxatra sciences', place: 'the archive',
    title: 'Student Researcher — Naxxatra Sciences (2024 – 2025)',
    desc: 'Researched neural network topology and built deep learning educational models and Python exercises from first principles.',
    trait: 'student researcher at naxxatra. teaches neural nets from first principles.',
  },
];

// Hidden in cracked bricks around the city.
export const NOTES = [
  'scrawled note: "merged upstream into element-web (#34427). the matrix client. yes, that one."',
  'scrawled note: "aslprep #649. brain MRI pipelines, the real kind, used by real labs."',
  'scrawled note: "models handle language. code handles time."',
];

export const RADIO = {
  intro: [
    'evening, agent. subject goes by rizzler13. engineer. went quiet three days ago.',
    'five of their builds are still running somewhere in this city. each one guards a letter of the vault code.',
    'the vault is down at the docks, southeast. get the code, open the file, find out who they are.',
    'wasd to move, mouse to look, v swaps your view, m for the map. click to grab the mouse.',
  ],
  firstTerminal: 'the terminals talk. read them before you crack them.',
  fragment: (n, left) => left ? `fragment ${n} of 5. ${left} to go.` : 'that is all five. docks, southeast. the vault.',
  intel: 'side intel logged. not needed for the vault, but you came to know them, right?',
  water: "agents don't swim. back on land.",
  note: 'huh. someone hid that in a wall. logged.',
  idle: 'lost? press m. the map does fast travel.',
  vaultLocked: (have) => `vault's locked. you've got ${have} of 5 letters.`,
  vaultOpen: 'file is open. take your time. they would want you to read all of it.',
};
