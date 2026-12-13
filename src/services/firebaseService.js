// firebase service + localstorage fallback so the site still works offline
import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  onSnapshot, 
  getDocs,
  setDoc,
  deleteDoc, 
  doc, 
  serverTimestamp 
} from 'firebase/firestore';
import { 
  getAuth, 
  signInWithEmailAndPassword, 
  signOut 
} from 'firebase/auth';

const STORAGE_KEYS = {
  ARTICLES: 'codx_official_v1_articles',
  TEAM: 'codx_official_v1_officers',
  FRAMES: 'codx_official_v1_frames',
  TRACKS: 'codx_official_v1_committees',
  APPLICATIONS: 'codx_official_v1_applications',
  CONFIG: 'codx_firebase_config_v2',
  ADMIN_SESSION: 'codx_official_v1_admin_session'
};

// default cloud config for CODX Firebase project
const DEFAULT_FIREBASE_CONFIG = {
  projectId: "codx-fb513",
  appId: "1:275514758589:web:6769112d89941d02a46ed4",
  storageBucket: "codx-fb513.firebasestorage.app",
  apiKey: "AIzaSyDX8qX0VdT1U8Y0fUgCy4kQDJ1npsvUYa8",
  authDomain: "codx-fb513.firebaseapp.com",
  messagingSenderId: "275514758589",
  measurementId: "G-1B9Y3597F6"
};

// official CODX committees for the membership application form
const INITIAL_TRACKS = [
  {
    id: 'comm-ccl',
    name: 'Committee of Codes and Languages (CCL)',
    description: 'Software engineering, programming workshops, web & application development, and technical projects'
  },
  {
    id: 'comm-cmd',
    name: 'Creatives on Media and Designs (CMD)',
    description: 'Visual branding, UI/UX design, digital graphics, and official publication materials'
  },
  {
    id: 'comm-dmc',
    name: 'Documentation and Media Coverage (DMC)',
    description: 'Event photography, videography, media production, and campus event coverage'
  },
  {
    id: 'comm-smc',
    name: 'Social Media Committee (SMC)',
    description: 'Digital content strategy, community engagement, and social media communications'
  },
  {
    id: 'comm-prea',
    name: 'Public Relations and External Affairs (PREA)',
    description: 'External partnerships, organization linkages, sponsorships, and campus outreach'
  },
  {
    id: 'comm-spc',
    name: 'Secretariat and Programs Committee (SPC)',
    description: 'Event program design, official correspondence, documentation, and assembly coordination'
  },
  {
    id: 'comm-logitech',
    name: 'Logitech (Logistics & Technical)',
    description: 'Event logistics, venue technical setups, hardware, and audiovisual operations'
  },
  {
    id: 'comm-hrc',
    name: 'Human Resources Committee (HRC)',
    description: 'Member onboarding, officer welfare, community culture, and internal engagement'
  },
  {
    id: 'comm-general',
    name: 'General Membership',
    description: 'Join CODX assemblies, workshops, hackathons, and collaborative peer-learning sessions'
  }
];

// clean production applications list (no dummy test entries)
const INITIAL_APPLICATIONS = [];

// preset frames for the avatar generator
const INITIAL_FRAMES = [
  {
    id: 'frame-1',
    title: 'CODX Gen-2 Official Apex',
    event: 'FEU Diliman Org Official',
    badge: 'SIGNATURE 2026',
    accentColor: '#a855f7',
    styleType: 'neon-apex',
    description: 'Minimalist neon violet edge with FEU Diliman CODX insignia'
  },
  {
    id: 'frame-2',
    title: 'FEU Tamaraw Tech Week 2026',
    event: 'Campus Tech Festival',
    badge: 'FEU DILIMAN',
    accentColor: '#fbbf24',
    styleType: 'feu-gold',
    description: 'Gold & green ambient neon ring celebrating FEU Diliman innovation'
  },
  {
    id: 'frame-3',
    title: 'Dextron Cybernetic Visor',
    event: 'Mascot Edition',
    badge: 'DEXTRON // IT',
    accentColor: '#818cf8',
    styleType: 'dextron-visor',
    description: 'Futuristic frosted cybernetic ring modeled after Dextron’s visor'
  },
  {
    id: 'frame-4',
    title: 'HackDiliman 2026 Vanguard',
    event: 'Flagship Hackathon',
    badge: 'HACKER ELITE',
    accentColor: '#ec4899',
    styleType: 'hack-vanguard',
    description: 'Geometric faceted frosted bevel for registered hackathon contenders'
  },
  {
    id: 'frame-5',
    title: 'General Assembly // Member Pass',
    event: 'Semester Induction',
    badge: 'MEMBER PASS',
    accentColor: '#38bdf8',
    styleType: 'aurora-minimal',
    description: 'Ultra-thin frosted glass rim with holographic member stamp'
  },
  {
    id: 'frame-6',
    title: 'CODX Official Member Frame',
    event: 'FEU Diliman Edition',
    badge: 'MEMBER PASS',
    accentColor: '#FFD700',
    styleType: 'custom-png',
    overlayUrl: '/assets/frame.png',
    description: 'Official transparent cybernetic member frame with gold & purple accents'
  }
];

// official degree programs & academic specializations (FEU Diliman College of Computer Studies)
const INITIAL_ARTICLES = [
  {
    id: 'art-ccs-1',
    title: 'BS in Computer Science (BSCS)',
    programCode: 'BSCS',
    specialization: 'Software Engineering',
    category: 'Academic Program Spotlight',
    badge: 'SOFTWARE ENGINEERING',
    date: 'FEU DILIMAN CCS',
    author: 'College of Computer Studies',
    readTime: '4-Year Degree',
    focus: 'Algorithmic foundations, large-scale software design, application development, and mobile programming.',
    excerpt: 'Algorithmic foundations, large-scale software design, application development, and mobile programming.',
    content: 'The Bachelor of Science in Computer Science (BSCS) with specialization in Software Engineering at FEU Diliman equips students with rigorous algorithmic foundations, architectural patterns for large-scale software design, enterprise and cloud application development, and modern mobile programming frameworks. The program prepares graduates to become software architects, systems engineers, and technology leaders in global tech environments.',
    imageUrl: null,
    iconType: 'code',
    tags: ['SoftwareEngineering', 'Algorithms', 'ApplicationDesign', 'MobileDev'],
    linkUrl: '#contact',
    linkLabel: null,
    facebookUrl: ''
  },
  {
    id: 'art-ccs-2',
    title: 'BS in Information Technology (BSIT) - Cybersecurity Track',
    programCode: 'BSIT',
    specialization: 'Cybersecurity (New)',
    category: 'Academic Program Spotlight',
    badge: 'CYBER DEFENSE',
    date: 'FEU DILIMAN CCS',
    author: 'College of Computer Studies',
    readTime: '4-Year Degree',
    focus: 'Managing threat vulnerabilities, network security, and organization infrastructure defense.',
    excerpt: 'Managing threat vulnerabilities, network security, and organization infrastructure defense.',
    content: 'The BS in Information Technology (BSIT) Cybersecurity track is FEU Diliman\'s state-of-the-art specialization designed to confront modern threat landscapes. Students master proactive vulnerability assessment, penetration testing, defensive network operations, incident response, digital forensics, and zero-trust organizational infrastructure protection.',
    imageUrl: null,
    iconType: 'security',
    tags: ['Cybersecurity', 'NetworkSecurity', 'ThreatDefense', 'Infrastructure'],
    linkUrl: '#contact',
    linkLabel: null,
    facebookUrl: ''
  },
  {
    id: 'art-ccs-3',
    title: 'BS in Information Technology (BSIT) - Animation & Game Dev Track',
    programCode: 'BSIT',
    specialization: 'Animation and Game Development',
    category: 'Academic Program Spotlight',
    badge: 'CREATIVE TECH',
    date: 'FEU DILIMAN CCS',
    author: 'College of Computer Studies',
    readTime: '4-Year Degree',
    focus: 'Covers 3D animation environments and game design practices.',
    excerpt: 'Covers 3D animation environments and game design practices.',
    content: 'The Animation and Game Development specialization empowers students to design and build immersive interactive digital experiences. The curriculum covers 3D animation environments, character rigging, procedural rendering engines, physics simulations, sound design, and industry-standard game design practices across console, PC, and mobile platforms.',
    imageUrl: null,
    iconType: 'gaming',
    tags: ['Animation', 'GameDevelopment', '3DEnvironments', 'GameDesign'],
    linkUrl: '#contact',
    linkLabel: null,
    facebookUrl: ''
  },
  {
    id: 'art-ccs-4',
    title: 'BS in Information Technology (BSIT) - Web & Mobile Applications Track',
    programCode: 'BSIT',
    specialization: 'Web and Mobile Applications',
    category: 'Academic Program Spotlight',
    badge: 'COMMERCIAL TECH',
    date: 'FEU DILIMAN CCS',
    author: 'College of Computer Studies',
    readTime: '4-Year Degree',
    focus: 'Focuses on commercial tech deployment, software integration, and real-world system implementations.',
    excerpt: 'Focuses on commercial tech deployment, software integration, and real-world system implementations.',
    content: 'The Web and Mobile Applications track focuses on high-impact commercial tech deployment, cross-platform mobile engineering, cloud systems integration, full-stack microservice architectures, and real-world enterprise implementations. Students gain the agile engineering skills required to build, test, and ship mission-critical digital products.',
    imageUrl: null,
    iconType: 'web',
    tags: ['WebApps', 'MobileApps', 'SoftwareIntegration', 'CommercialTech'],
    linkUrl: '#contact',
    linkLabel: null,
    facebookUrl: ''
  }
];

// Official CODX Masterlist of Officers (Collective of Digital Xplorers - FEU Diliman)
const INITIAL_TEAM = [
  // --- EXECUTIVE BOARD (7 Active) ---
  {
    id: 'officer-1',
    name: 'Richmond A. Mones',
    role: 'President',
    division: 'Executive Board',
    badge: 'PRESIDENT',
    category: 'EXEC',
    course: 'BSIT-WMA',
    year: '2nd Year',
    courseYear: 'BSIT-WMA • 2nd Year',
    bio: 'President of the Collective of Digital Xplorers (CODX) at FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['Executive Board', 'President', 'BSIT-WMA']
  },
  {
    id: 'officer-2',
    name: 'Lindbergh E. Falqueza II',
    role: 'Vice President - IT',
    division: 'Executive Board',
    badge: 'EXEC BOARD',
    category: 'EXEC',
    course: 'BSIT-CST',
    year: '3rd Year',
    courseYear: 'BSIT-CST • 3rd Year',
    bio: 'Vice President for Information Technology of CODX at FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['Executive Board', 'VP-IT', 'BSIT-CST']
  },
  {
    id: 'officer-3',
    name: 'Paul V. Ladera',
    role: 'Vice President - CS',
    division: 'Executive Board',
    badge: 'EXEC BOARD',
    category: 'EXEC',
    course: 'BSCS-SE',
    year: '2nd Year',
    courseYear: 'BSCS-SE • 2nd Year',
    bio: 'Vice President for Computer Science of CODX at FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['Executive Board', 'VP-CS', 'BSCS-SE']
  },
  {
    id: 'officer-4',
    name: 'Luigi Matteo Sandino S. Bautista',
    role: 'Vice President - Externals',
    division: 'Executive Board',
    badge: 'EXEC BOARD',
    category: 'EXEC',
    course: 'BSIT-AGD',
    year: '2nd Year',
    courseYear: 'BSIT-AGD • 2nd Year',
    bio: 'Vice President for External Affairs of CODX at FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['Executive Board', 'VP-Externals', 'BSIT-AGD']
  },
  {
    id: 'officer-5',
    name: 'John Paul Osias',
    role: 'Vice President - Marketing',
    division: 'Executive Board',
    badge: 'EXEC BOARD',
    category: 'EXEC',
    course: 'BSIT-WMA',
    year: '4th Year',
    courseYear: 'BSIT-WMA • 4th Year',
    bio: 'Vice President for Marketing of CODX at FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['Executive Board', 'VP-Marketing', 'BSIT-WMA']
  },
  {
    id: 'officer-6',
    name: 'Giulia Margaux Villanueva',
    role: 'Vice President - Finance',
    division: 'Executive Board',
    badge: 'EXEC BOARD',
    category: 'EXEC',
    course: 'BSIT-AGD',
    year: '3rd Year',
    courseYear: 'BSIT-AGD • 3rd Year',
    bio: 'Vice President for Finance of CODX at FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['Executive Board', 'VP-Finance', 'BSIT-AGD']
  },
  {
    id: 'officer-7',
    name: 'Aldous Irvin D. Ali',
    role: 'Secretary',
    division: 'Executive Board',
    badge: 'EXEC BOARD',
    category: 'EXEC',
    course: 'BSIT-CST',
    year: '2nd Year',
    courseYear: 'BSIT-CST • 2nd Year',
    bio: 'Executive Secretary of CODX at FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['Executive Board', 'Secretary', 'BSIT-CST']
  },

  // --- DIRECTORS (3 Active) ---
  {
    id: 'officer-8',
    name: 'Benedict P. Navarro',
    role: 'Director for DMC',
    division: 'Documentation and Media Coverage',
    badge: 'DIRECTOR',
    category: 'DIRECTOR',
    course: 'BSIT-WMA',
    year: '2nd Year',
    courseYear: 'BSIT-WMA • 2nd Year',
    bio: 'Director for Documentation and Media Coverage (DMC) at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['Directors', 'DMC', 'BSIT-WMA']
  },
  {
    id: 'officer-9',
    name: 'Miyaka Maxene S. Porlares',
    role: 'Director for CMD',
    division: 'Creatives on Media and Designs',
    badge: 'DIRECTOR',
    category: 'DIRECTOR',
    course: 'BSIT-WMA',
    year: '1st Year',
    courseYear: 'BSIT-WMA • 1st Year',
    bio: 'Director for Creatives on Media and Designs (CMD) at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['Directors', 'CMD', 'BSIT-WMA']
  },
  {
    id: 'officer-10',
    name: 'Tyrone T. Saplala',
    role: 'Director for CCL',
    division: 'Committee of Codes and Languages',
    badge: 'DIRECTOR',
    category: 'DIRECTOR',
    course: 'BSCS-SE',
    year: '1st Year',
    courseYear: 'BSCS-SE • 1st Year',
    bio: 'Director for the Committee of Codes and Languages (CCL) at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['Directors', 'CCL', 'BSCS-SE']
  },

  // --- SOCIAL MEDIA COMMITTEE (2 Active) ---
  {
    id: 'officer-11',
    name: 'Samantha Nicole M. Banagan',
    role: 'SMC Rookie',
    division: 'Social Media Committee',
    badge: 'SMC',
    category: 'COMMITTEE',
    course: 'BSIT-WMA',
    year: '1st Year',
    courseYear: 'BSIT-WMA • 1st Year',
    bio: 'Social Media Committee officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['SMC', 'Social Media', 'BSIT-WMA']
  },
  {
    id: 'officer-12',
    name: 'Mikaella Angelic S. Delos Santos',
    role: 'SMC Rookie',
    division: 'Social Media Committee',
    badge: 'SMC',
    category: 'COMMITTEE',
    course: 'BSIT-WMA',
    year: '1st Year',
    courseYear: 'BSIT-WMA • 1st Year',
    bio: 'Social Media Committee officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['SMC', 'Social Media', 'BSIT-WMA']
  },

  // --- PUBLIC RELATIONS AND EXTERNAL AFFAIRS (2 Active) ---
  {
    id: 'officer-13',
    name: 'Michael Angelo Tagle',
    role: 'PREA Rookie',
    division: 'Public Relations and External Affairs',
    badge: 'PREA',
    category: 'COMMITTEE',
    course: 'BSIT-AGD',
    year: '2nd Year',
    courseYear: 'BSIT-AGD • 2nd Year',
    bio: 'Public Relations and External Affairs officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['PREA', 'External Affairs', 'BSIT-AGD']
  },
  {
    id: 'officer-14',
    name: 'Ralph Jason B. Pascual',
    role: 'PREA Rookie',
    division: 'Public Relations and External Affairs',
    badge: 'PREA',
    category: 'COMMITTEE',
    course: 'BSIT-WMA',
    year: '1st Year',
    courseYear: 'BSIT-WMA • 1st Year',
    bio: 'Public Relations and External Affairs officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['PREA', 'External Affairs', 'BSIT-WMA']
  },

  // --- DOCUMENTATION AND MEDIA COVERAGE (3 Active) ---
  {
    id: 'officer-15',
    name: 'Darryl Jhim L. Francisco',
    role: 'DMC Senior',
    division: 'Documentation and Media Coverage',
    badge: 'DMC',
    category: 'COMMITTEE',
    course: 'BSIT-WMA',
    year: '4th Year',
    courseYear: 'BSIT-WMA • 4th Year',
    bio: 'Documentation and Media Coverage Senior officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['DMC', 'Media Coverage', 'BSIT-WMA']
  },
  {
    id: 'officer-16',
    name: 'Lariza Chiles I. Mamon',
    role: 'DMC Junior',
    division: 'Documentation and Media Coverage',
    badge: 'DMC',
    category: 'COMMITTEE',
    course: 'BSIT-AGD',
    year: '2nd Year',
    courseYear: 'BSIT-AGD • 2nd Year',
    bio: 'Documentation and Media Coverage Junior officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['DMC', 'Media Coverage', 'BSIT-AGD']
  },
  {
    id: 'officer-17',
    name: 'Stephanie C. Estal',
    role: 'DMC Rookie',
    division: 'Documentation and Media Coverage',
    badge: 'DMC',
    category: 'COMMITTEE',
    course: 'BSIT-CST',
    year: '1st Year',
    courseYear: 'BSIT-CST • 1st Year',
    bio: 'Documentation and Media Coverage officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['DMC', 'Media Coverage', 'BSIT-CST']
  },

  // --- COMMITTEE OF CODES AND LANGUAGES (1 Active) ---
  {
    id: 'officer-18',
    name: 'Joshua Benedict V. Cruz',
    role: 'CCL Junior',
    division: 'Committee of Codes and Languages',
    badge: 'CCL',
    category: 'COMMITTEE',
    course: 'BSIT-WMA',
    year: '2nd Year',
    courseYear: 'BSIT-WMA • 2nd Year',
    bio: 'Committee of Codes and Languages Junior officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['CCL', 'Codes & Languages', 'BSIT-WMA']
  },

  // --- CREATIVES ON MEDIA AND DESIGNS (3 Active) ---
  {
    id: 'officer-19',
    name: 'Janaya Keinisha L. Nisperos',
    role: 'CMD Junior',
    division: 'Creatives on Media and Designs',
    badge: 'CMD',
    category: 'COMMITTEE',
    course: 'BSIT-WMA',
    year: '2nd Year',
    courseYear: 'BSIT-WMA • 2nd Year',
    bio: 'Creatives on Media and Designs Junior officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['CMD', 'Creatives', 'BSIT-WMA']
  },
  {
    id: 'officer-20',
    name: 'Avery Neliel H. Tolentino',
    role: 'CMD Rookie',
    division: 'Creatives on Media and Designs',
    badge: 'CMD',
    category: 'COMMITTEE',
    course: 'BSCS-SE',
    year: '1st Year',
    courseYear: 'BSCS-SE • 1st Year',
    bio: 'Creatives on Media and Designs officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['CMD', 'Creatives', 'BSCS-SE']
  },
  {
    id: 'officer-21',
    name: 'Zoe Joy M. Reloj',
    role: 'CMD Rookie',
    division: 'Creatives on Media and Designs',
    badge: 'CMD',
    category: 'COMMITTEE',
    course: 'BSIT-WMA',
    year: '2nd Year',
    courseYear: 'BSIT-WMA • 2nd Year',
    bio: 'Creatives on Media and Designs officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['CMD', 'Creatives', 'BSIT-WMA']
  },

  // --- SECRETARIAT AND PROGRAMS COMMITTEE (2 Active) ---
  {
    id: 'officer-22',
    name: 'Reneanne Claire O. Guilas',
    role: 'SPC Senior',
    division: 'Secretariat and Programs Committee',
    badge: 'SPC',
    category: 'COMMITTEE',
    course: 'BSIT-WMA',
    year: '4th Year',
    courseYear: 'BSIT-WMA • 4th Year',
    bio: 'Secretariat and Programs Committee Senior officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['SPC', 'Secretariat & Programs', 'BSIT-WMA']
  },
  {
    id: 'officer-23',
    name: 'Jon Yusef O. Baria',
    role: 'SPC Rookie',
    division: 'Secretariat and Programs Committee',
    badge: 'SPC',
    category: 'COMMITTEE',
    course: 'BSIT-CST',
    year: '1st Year',
    courseYear: 'BSIT-CST • 1st Year',
    bio: 'Secretariat and Programs Committee officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['SPC', 'Secretariat & Programs', 'BSIT-CST']
  },

  // --- LOGITECH (2 Active) ---
  {
    id: 'officer-24',
    name: 'Tay Shaun Russ Tiria',
    role: 'Logitech Junior',
    division: 'Logitech Committee',
    badge: 'LOGITECH',
    category: 'COMMITTEE',
    course: 'BSIT-WMA',
    year: '2nd Year',
    courseYear: 'BSIT-WMA • 2nd Year',
    bio: 'Logitech Committee Junior officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['Logitech', 'Logistics & Tech', 'BSIT-WMA']
  },
  {
    id: 'officer-25',
    name: 'Anthony J. Mendoza',
    role: 'Logitech Rookie',
    division: 'Logitech Committee',
    badge: 'LOGITECH',
    category: 'COMMITTEE',
    course: 'BSCS-SE',
    year: '1st Year',
    courseYear: 'BSCS-SE • 1st Year',
    bio: 'Logitech Committee officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['Logitech', 'Logistics & Tech', 'BSCS-SE']
  },

  // --- HUMAN RESOURCES COMMITTEE (1 Active) ---
  {
    id: 'officer-26',
    name: 'Karl Anthony M. Fernandez',
    role: 'HRC Rookie',
    division: 'Human Resources Committee',
    badge: 'HRC',
    category: 'COMMITTEE',
    course: 'BSCS-SE',
    year: '2nd Year',
    courseYear: 'BSCS-SE • 2nd Year',
    bio: 'Human Resources Committee officer at CODX FEU Diliman.',
    github: '',
    linkedin: '',
    facebook: '',
    website: '',
    avatar: null,
    tags: ['HRC', 'Human Resources', 'BSCS-SE']
  }
];

class FirebaseDataService {
  constructor() {
    this.app = null;
    this.db = null;
    this.auth = null;
    this.isFirebaseReady = false;
    this.listeners = {
      articles: [],
      team: [],
      frames: [],
      tracks: [],
      applications: []
    };
    this._seededCols = {};
    this.init();
  }

  init() {
    const savedConfig = this.getFirebaseConfig();
    if (savedConfig && savedConfig.apiKey && savedConfig.projectId) {
      try {
        if (!getApps().length) {
          this.app = initializeApp(savedConfig);
        } else {
          this.app = getApp();
        }
        this.db = getFirestore(this.app);
        this.auth = getAuth(this.app);
        this.isFirebaseReady = true;
      } catch (err) {
        console.warn('[CODX Firebase] Cloud initialization fallback:', err);
        this.isFirebaseReady = false;
      }
    }

    // seed localstorage with defaults so dev mode works right away
    try {
      const storedArticles = localStorage.getItem(STORAGE_KEYS.ARTICLES);
      if (!storedArticles) {
        localStorage.setItem(STORAGE_KEYS.ARTICLES, JSON.stringify(INITIAL_ARTICLES));
      } else {
        const parsed = JSON.parse(storedArticles);
        const cleaned = parsed.map(a => {
          if (a.imageUrl && a.imageUrl.includes('/assets/')) {
            return { ...a, imageUrl: null };
          }
          return a;
        });
        localStorage.setItem(STORAGE_KEYS.ARTICLES, JSON.stringify(cleaned));
      }

      const storedTeam = localStorage.getItem(STORAGE_KEYS.TEAM);
      if (!storedTeam) {
        localStorage.setItem(STORAGE_KEYS.TEAM, JSON.stringify(INITIAL_TEAM));
      } else {
        const parsedTeam = JSON.parse(storedTeam);
        const cleanedTeam = parsedTeam.map(m => {
          if (m.avatar && m.avatar.includes('/assets/')) {
            return { ...m, avatar: null };
          }
          return m;
        });
        localStorage.setItem(STORAGE_KEYS.TEAM, JSON.stringify(cleanedTeam));
      }

      const storedFrames = localStorage.getItem(STORAGE_KEYS.FRAMES);
      if (!storedFrames) {
        localStorage.setItem(STORAGE_KEYS.FRAMES, JSON.stringify(INITIAL_FRAMES));
      } else {
        const parsedFrames = JSON.parse(storedFrames);
        const cleanedFrames = parsedFrames.map(f => {
          if (f.overlayUrl && f.overlayUrl.includes('logo pin.png')) {
            return { ...f, overlayUrl: '/assets/frame.png', title: 'CODX Official Member Frame' };
          }
          return f;
        });
        localStorage.setItem(STORAGE_KEYS.FRAMES, JSON.stringify(cleanedFrames));
      }

      if (!localStorage.getItem(STORAGE_KEYS.TRACKS)) {
        localStorage.setItem(STORAGE_KEYS.TRACKS, JSON.stringify(INITIAL_TRACKS));
      }

      if (!localStorage.getItem(STORAGE_KEYS.APPLICATIONS)) {
        localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(INITIAL_APPLICATIONS));
      }
    } catch (e) {
      console.warn('Storage sync issue:', e);
    }
  }

  // Helper to sort Firestore docs cleanly and seed default items before first mutation
  _sortDocs(items) {
    return items.slice().sort((a, b) => {
      const oa = typeof a._order === 'number' ? a._order : 999999;
      const ob = typeof b._order === 'number' ? b._order : 999999;
      return oa - ob;
    });
  }

  async _ensureSeeded(colName, localGetter) {
    if (!this.isFirebaseReady || !this.db || this._seededCols[colName]) return;
    try {
      const snap = await getDocs(collection(this.db, colName));
      if (snap.empty) {
        const defaults = localGetter();
        await Promise.all(
          defaults.map((item, idx) => {
            const docId = String(item.id || `${colName}-${idx}`);
            return setDoc(doc(this.db, colName, docId), { ...item, _order: idx });
          })
        );
      }
      this._seededCols[colName] = true;
    } catch (err) {
      console.warn(`Seed check fallback for ${colName}:`, err);
    }
  }

  _subscribeCollection(listenerKey, colName, storageKey, localGetter, callback, allowEmptyCloud = false) {
    this.listeners[listenerKey].push(callback);
    callback(localGetter());

    let firestoreUnsub = null;
    if (this.isFirebaseReady && this.db) {
      try {
        const colRef = collection(this.db, colName);
        firestoreUnsub = onSnapshot(
          colRef,
          (snap) => {
            if (!snap.empty || allowEmptyCloud) {
              if (snap.empty && !this._seededCols[colName]) {
                callback(localGetter());
                return;
              }
              const items = this._sortDocs(
                snap.docs.map((d) => ({
                  ...d.data(),
                  id: d.id,
                  createdAt:
                    d.data().createdAt && typeof d.data().createdAt.toDate === 'function'
                      ? d.data().createdAt.toDate().toISOString()
                      : d.data().createdAt
                }))
              );
              try {
                localStorage.setItem(storageKey, JSON.stringify(items));
              } catch {
                // ignore quota errors
              }
              callback(items);
            } else {
              callback(localGetter());
            }
          },
          () => callback(localGetter())
        );
      } catch (e) {
        console.warn(`${colName} snapshot fallback:`, e);
      }
    }

    const handleStorage = (e) => {
      if (e.key === storageKey) {
        callback(localGetter());
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      if (typeof firestoreUnsub === 'function') firestoreUnsub();
      this.listeners[listenerKey] = this.listeners[listenerKey].filter((cb) => cb !== callback);
      window.removeEventListener('storage', handleStorage);
    };
  }

  // frames
  subscribeFrames(callback) {
    return this._subscribeCollection(
      'frames',
      'frames',
      STORAGE_KEYS.FRAMES,
      () => this.getLocalFrames(),
      callback
    );
  }

  getLocalFrames() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.FRAMES);
      return data ? JSON.parse(data) : INITIAL_FRAMES;
    } catch {
      return INITIAL_FRAMES;
    }
  }

  async addFrame(frameData) {
    const current = this.getLocalFrames();
    const newFrame = {
      ...frameData,
      id: 'frame-' + Date.now(),
      _order: -Date.now()
    };

    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('frames', () => current);
        await setDoc(doc(this.db, 'frames', newFrame.id), newFrame);
      } catch (err) {
        console.warn('Add frame Firestore fallback:', err);
      }
    }

    const updated = [newFrame, ...current];
    localStorage.setItem(STORAGE_KEYS.FRAMES, JSON.stringify(updated));
    this.listeners.frames.forEach((cb) => cb(updated));
    return newFrame;
  }

  async deleteFrame(id) {
    const current = this.getLocalFrames();
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('frames', () => current);
        await deleteDoc(doc(this.db, 'frames', id));
      } catch (err) {
        console.warn('Delete frame Firestore fallback:', err);
      }
    }

    const updated = current.filter((f) => f.id !== id);
    localStorage.setItem(STORAGE_KEYS.FRAMES, JSON.stringify(updated));
    this.listeners.frames.forEach((cb) => cb(updated));
    return true;
  }

  // articles & announcements
  subscribeArticles(callback) {
    return this._subscribeCollection(
      'articles',
      'articles',
      STORAGE_KEYS.ARTICLES,
      () => this.getLocalArticles(),
      callback
    );
  }

  getLocalArticles() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.ARTICLES);
      return data ? JSON.parse(data) : INITIAL_ARTICLES;
    } catch {
      return INITIAL_ARTICLES;
    }
  }

  async addArticle(data) {
    const current = this.getLocalArticles();
    const newArt = {
      ...data,
      id: 'art-' + Date.now(),
      _order: -Date.now()
    };
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('articles', () => current);
        await setDoc(doc(this.db, 'articles', newArt.id), {
          ...newArt,
          createdAt: serverTimestamp()
        });
      } catch (err) {
        console.warn('Add article Firestore fallback:', err);
      }
    }
    const updated = [newArt, ...current];
    localStorage.setItem(STORAGE_KEYS.ARTICLES, JSON.stringify(updated));
    this.listeners.articles.forEach((cb) => cb(updated));
    return newArt;
  }

  async updateArticle(id, data) {
    const current = this.getLocalArticles();
    const updated = current.map((a) => (a.id === id ? { ...a, ...data } : a));
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('articles', () => current);
        const target = updated.find((a) => a.id === id) || data;
        await setDoc(doc(this.db, 'articles', id), target, { merge: true });
      } catch (err) {
        console.warn('Update article Firestore fallback:', err);
      }
    }
    localStorage.setItem(STORAGE_KEYS.ARTICLES, JSON.stringify(updated));
    this.listeners.articles.forEach((cb) => cb(updated));
    return true;
  }

  async deleteArticle(id) {
    const current = this.getLocalArticles();
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('articles', () => current);
        await deleteDoc(doc(this.db, 'articles', id));
      } catch (err) {
        console.warn('Delete article Firestore fallback:', err);
      }
    }
    const updated = current.filter((a) => a.id !== id);
    localStorage.setItem(STORAGE_KEYS.ARTICLES, JSON.stringify(updated));
    this.listeners.articles.forEach((cb) => cb(updated));
    return true;
  }

  // team / officers
  subscribeTeam(callback) {
    return this._subscribeCollection(
      'team',
      'codx_officers',
      STORAGE_KEYS.TEAM,
      () => this.getLocalTeam(),
      callback
    );
  }

  getLocalTeam() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.TEAM);
      return data ? JSON.parse(data) : INITIAL_TEAM;
    } catch {
      return INITIAL_TEAM;
    }
  }

  async addTeamMember(data) {
    const current = this.getLocalTeam();
    const newMember = {
      ...data,
      id: 'team-' + Date.now(),
      _order: current.length + 1
    };
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('codx_officers', () => current);
        await setDoc(doc(this.db, 'codx_officers', newMember.id), newMember);
      } catch (err) {
        console.warn('Add team member Firestore fallback:', err);
      }
    }
    const updated = [...current, newMember];
    localStorage.setItem(STORAGE_KEYS.TEAM, JSON.stringify(updated));
    this.listeners.team.forEach((cb) => cb(updated));
    return newMember;
  }

  async updateTeamMember(id, data) {
    const current = this.getLocalTeam();
    const updated = current.map((m) => (m.id === id ? { ...m, ...data } : m));
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('codx_officers', () => current);
        const target = updated.find((m) => m.id === id) || data;
        await setDoc(doc(this.db, 'codx_officers', id), target, { merge: true });
      } catch (err) {
        console.warn('Update team member Firestore fallback:', err);
      }
    }
    localStorage.setItem(STORAGE_KEYS.TEAM, JSON.stringify(updated));
    this.listeners.team.forEach((cb) => cb(updated));
    return true;
  }

  async deleteTeamMember(id) {
    const current = this.getLocalTeam();
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('codx_officers', () => current);
        await deleteDoc(doc(this.db, 'codx_officers', id));
      } catch (err) {
        console.warn('Delete team member Firestore fallback:', err);
      }
    }
    const updated = current.filter((m) => m.id !== id);
    localStorage.setItem(STORAGE_KEYS.TEAM, JSON.stringify(updated));
    this.listeners.team.forEach((cb) => cb(updated));
    return true;
  }

  // student tracks / official committees
  subscribeTracks(callback) {
    return this._subscribeCollection(
      'tracks',
      'codx_committees',
      STORAGE_KEYS.TRACKS,
      () => this.getLocalTracks(),
      callback
    );
  }

  getLocalTracks() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.TRACKS);
      return data ? JSON.parse(data) : INITIAL_TRACKS;
    } catch {
      return INITIAL_TRACKS;
    }
  }

  async addTrack(trackData) {
    const current = this.getLocalTracks();
    const newTrack = {
      ...trackData,
      id: 'track-' + Date.now(),
      _order: current.length + 1
    };
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('codx_committees', () => current);
        await setDoc(doc(this.db, 'codx_committees', newTrack.id), newTrack);
      } catch (err) {
        console.warn('Add track Firestore fallback:', err);
      }
    }
    const updated = [...current, newTrack];
    localStorage.setItem(STORAGE_KEYS.TRACKS, JSON.stringify(updated));
    this.listeners.tracks.forEach((cb) => cb(updated));
    return newTrack;
  }

  async updateTrack(id, data) {
    const current = this.getLocalTracks();
    const updated = current.map((t) => (t.id === id ? { ...t, ...data } : t));
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('codx_committees', () => current);
        const target = updated.find((t) => t.id === id) || data;
        await setDoc(doc(this.db, 'codx_committees', id), target, { merge: true });
      } catch (err) {
        console.warn('Update track Firestore fallback:', err);
      }
    }
    localStorage.setItem(STORAGE_KEYS.TRACKS, JSON.stringify(updated));
    this.listeners.tracks.forEach((cb) => cb(updated));
    return true;
  }

  async deleteTrack(id) {
    const current = this.getLocalTracks();
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('codx_committees', () => current);
        await deleteDoc(doc(this.db, 'codx_committees', id));
      } catch (err) {
        console.warn('Delete track Firestore fallback:', err);
      }
    }
    const updated = current.filter((t) => t.id !== id);
    localStorage.setItem(STORAGE_KEYS.TRACKS, JSON.stringify(updated));
    this.listeners.tracks.forEach((cb) => cb(updated));
    return true;
  }

  // membership applications
  subscribeApplications(callback) {
    this._seededCols.applications = true;
    return this._subscribeCollection(
      'applications',
      'applications',
      STORAGE_KEYS.APPLICATIONS,
      () => this.getLocalApplications(),
      callback,
      true
    );
  }

  getLocalApplications() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.APPLICATIONS);
      return data ? JSON.parse(data) : INITIAL_APPLICATIONS;
    } catch {
      return INITIAL_APPLICATIONS;
    }
  }

  async submitApplication(appData) {
    const newApp = {
      ...appData,
      id: 'app-' + Date.now(),
      status: appData.status || 'pending',
      createdAt: appData.createdAt || new Date().toISOString(),
      _order: -Date.now()
    };

    if (this.isFirebaseReady && this.db) {
      try {
        await setDoc(doc(this.db, 'applications', newApp.id), {
          ...newApp,
          createdAt: serverTimestamp()
        });
      } catch (err) {
        console.warn('Submit application Firestore fallback:', err);
      }
    }

    const current = this.getLocalApplications();
    const updated = [newApp, ...current];
    localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(updated));
    this.listeners.applications.forEach((cb) => cb(updated));
    return newApp;
  }

  async updateApplicationStatus(id, status) {
    if (this.isFirebaseReady && this.db) {
      try {
        await setDoc(doc(this.db, 'applications', id), { status }, { merge: true });
      } catch (err) {
        console.warn('Update application status Firestore fallback:', err);
      }
    }
    const current = this.getLocalApplications();
    const updated = current.map((a) => (a.id === id ? { ...a, status } : a));
    localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(updated));
    this.listeners.applications.forEach((cb) => cb(updated));
    return true;
  }

  async deleteApplication(id) {
    if (this.isFirebaseReady && this.db) {
      try {
        await deleteDoc(doc(this.db, 'applications', id));
      } catch (err) {
        console.warn('Delete application Firestore fallback:', err);
      }
    }
    const current = this.getLocalApplications();
    const updated = current.filter((a) => a.id !== id);
    localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(updated));
    this.listeners.applications.forEach((cb) => cb(updated));
    return true;
  }

  // admin auth
  async loginAdmin(username, password) {
    const cleanUser = (username || '').trim();

    if (cleanUser.toUpperCase() === 'CODXADMIN' && password === 'CODXthebest') {
      const adminUser = {
        username: 'CODXADMIN',
        email: 'CODXADMIN',
        uid: 'codx-admin-officer',
        provider: 'codx-admin'
      };
      sessionStorage.setItem(STORAGE_KEYS.ADMIN_SESSION, JSON.stringify(adminUser));
      return { success: true, user: adminUser };
    }

    if (cleanUser.includes('@') && this.isFirebaseReady && this.auth) {
      try {
        const userCredential = await signInWithEmailAndPassword(this.auth, cleanUser, password);
        const adminUser = {
          username: userCredential.user.email,
          email: userCredential.user.email,
          uid: userCredential.user.uid,
          provider: 'firebase'
        };
        sessionStorage.setItem(STORAGE_KEYS.ADMIN_SESSION, JSON.stringify(adminUser));
        return { success: true, user: adminUser };
      } catch {
        // Fall through to standard auth error below
      }
    }

    return {
      success: false,
      error: 'Invalid admin username or password.'
    };
  }

  logoutAdmin() {
    if (this.isFirebaseReady && this.auth) {
      try { signOut(this.auth); } catch {}
    }
    sessionStorage.removeItem(STORAGE_KEYS.ADMIN_SESSION);
  }

  getAdminSession() {
    try {
      const data = sessionStorage.getItem(STORAGE_KEYS.ADMIN_SESSION);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }

  getFirebaseConfig() {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.CONFIG);
      if (stored) return JSON.parse(stored);
    } catch {}
    return DEFAULT_FIREBASE_CONFIG;
  }

  saveFirebaseConfig(config) {
    try {
      localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(config));
      this.init();
    } catch {}
  }

  async resetFactoryData() {
    localStorage.setItem(STORAGE_KEYS.ARTICLES, JSON.stringify(INITIAL_ARTICLES));
    localStorage.setItem(STORAGE_KEYS.TEAM, JSON.stringify(INITIAL_TEAM));
    localStorage.setItem(STORAGE_KEYS.FRAMES, JSON.stringify(INITIAL_FRAMES));
    localStorage.setItem(STORAGE_KEYS.TRACKS, JSON.stringify(INITIAL_TRACKS));
    localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(INITIAL_APPLICATIONS));

    if (this.isFirebaseReady && this.db) {
      const resetCol = async (colName, defaults) => {
        try {
          const snap = await getDocs(collection(this.db, colName));
          await Promise.all(snap.docs.map((d) => deleteDoc(doc(this.db, colName, d.id))));
          await Promise.all(
            defaults.map((item, idx) =>
              setDoc(doc(this.db, colName, String(item.id)), { ...item, _order: idx })
            )
          );
        } catch (err) {
          console.warn(`Factory reset Firestore fallback for ${colName}:`, err);
        }
      };

      await Promise.all([
        resetCol('articles', INITIAL_ARTICLES),
        resetCol('codx_officers', INITIAL_TEAM),
        resetCol('frames', INITIAL_FRAMES),
        resetCol('codx_committees', INITIAL_TRACKS),
        resetCol('applications', INITIAL_APPLICATIONS)
      ]);
    }

    this.listeners.articles.forEach((cb) => cb(INITIAL_ARTICLES));
    this.listeners.team.forEach((cb) => cb(INITIAL_TEAM));
    this.listeners.frames.forEach((cb) => cb(INITIAL_FRAMES));
    this.listeners.tracks.forEach((cb) => cb(INITIAL_TRACKS));
    this.listeners.applications.forEach((cb) => cb(INITIAL_APPLICATIONS));
  }
}

export const firebaseData = new FirebaseDataService();
