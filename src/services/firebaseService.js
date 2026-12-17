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
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserSessionPersistence
} from 'firebase/auth';

// Firestore security rules only allow this Firebase Auth account to write content.
// The username CODXADMIN maps to it; the password is verified by Firebase, never in this bundle.
const ADMIN_EMAIL = 'codxadmin@codx-fb513.web.app';

const STORAGE_KEYS = {
  ARTICLES: 'codx_official_v2_articles',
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

// Official CODX FEU Diliman Articles, Events & Facebook Dispatches (@FEUD.CODX)
const INITIAL_ARTICLES = [
  {
    id: 'codx-fb-official-hub',
    title: 'Welcome to CODX: Collective of Digital Xplorers at FEU Diliman',
    category: 'Announcement',
    badge: 'OFFICIAL @FEUD.CODX',
    date: 'A.Y. 2026-2027',
    location: 'FEU Diliman Campus',
    author: 'CODX FEU Diliman',
    readTime: '2 min read',
    excerpt: 'Official student organization under the College of Computer Studies (CCS) at FEU Diliman, uniting Tamaraw builders across software engineering, creative tech, AI, and cybersecurity.',
    content: 'Welcome to the official digital hub of the Collective of Digital Xplorers (CODX), the 2nd generation of APD under the College of Computer Studies (CCS) at FEU Diliman.\n\nFollow our official Facebook page (@FEUD.CODX) and check this bulletin for campus tech events, general assemblies, workshops, hackathons, committee recruitment updates, and community highlights.',
    imageUrl: '/assets/codx banner.png',
    tags: ['CODX', 'FEUDiliman', 'CCS', 'DigitalXplorers'],
    linkUrl: '',
    linkLabel: 'VIEW DETAILS',
    facebookUrl: 'https://www.facebook.com/FEUD.CODX'
  },
  {
    id: 'codx-fb-officers-2627',
    title: 'Official CODX Officers & Committee Leadership Roster (A.Y. 2026-2027)',
    category: 'Announcement',
    badge: 'LEADERSHIP 26-27',
    date: 'NOV 2026',
    location: 'FEU Diliman CCS',
    author: 'CODX Executive Board',
    readTime: '3 min read',
    excerpt: 'Introducing the 26 active Executive Board officers, Directors, and Committee leads serving the FEU Diliman tech community for A.Y. 2026-2027.',
    content: 'The Collective of Digital Xplorers (CODX) proudly presents its official A.Y. 2026-2027 leadership roster at FEU Diliman, led by President Richmond A. Mones alongside the Executive Board, Committee Directors, and active officers across CCL, CMD, DMC, SMC, PREA, SPC, Logitech, and HRC.\n\nExplore the full Officers Directory on the website or visit our official Facebook page (@FEUD.CODX) for committee announcements and initiatives.',
    imageUrl: '/assets/codx main.png',
    tags: ['CODXOfficers', 'Leadership', 'FEUDiliman', 'AY2627'],
    linkUrl: '#council',
    linkLabel: 'VIEW OFFICERS',
    facebookUrl: 'https://www.facebook.com/FEUD.CODX'
  },
  {
    id: 'codx-fb-membership-pfp',
    title: 'CODX Student Membership Application & Official Avatar Frame Blast',
    category: 'Event',
    badge: 'COMMUNITY DRIVE',
    date: 'A.Y. 2026-2027',
    location: 'FEU Diliman / Online Portal',
    author: 'CODX SMC & CMD',
    readTime: '2 min read',
    excerpt: 'Show your Tamaraw tech pride with the official CODX avatar frame and submit your student membership application across 8 specialized committees.',
    content: 'Ready to build, design, and innovate with fellow Tamaraws? Student membership applications for CODX FEU Diliman are open across all 8 official committees and General Membership.\n\nUse the built-in PFP Frame Generator on either the Full 3D site or CODX Lite Edition to wear the official CODX member frame on Facebook, Discord, and GitHub, then share your framed profile alongside @FEUD.CODX!',
    imageUrl: '/assets/frame.png',
    tags: ['JoinCODX', 'DPBlast', 'PFPFrame', 'FEUDiliman'],
    linkUrl: '#pfp-forge',
    linkLabel: 'TRY PFP FRAME',
    facebookUrl: 'https://www.facebook.com/FEUD.CODX'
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
        setPersistence(this.auth, browserSessionPersistence).catch(() => {});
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
        // keep stored articles as-is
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

  _safeSetLocal(key, value) {
    if (!this._memCache) this._memCache = {};
    this._memCache[key] = value;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn(`localStorage quota warning for ${key}:`, err);
    }
  }

  _safeGetLocal(key, fallback) {
    if (this._memCache && Array.isArray(this._memCache[key])) {
      return this._memCache[key];
    }
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : fallback;
    } catch {
      return fallback;
    }
  }

  _cleanDoc(obj) {
    const out = {};
    Object.keys(obj || {}).forEach((k) => {
      if (obj[k] !== undefined) out[k] = obj[k];
    });
    return out;
  }

  // Transparent-safe image optimizer so high-res PNG frames & photos always fit Firestore's 1 MiB limit
  async optimizeImageDataUrl(fileOrDataUrl, options = {}) {
    if (!fileOrDataUrl) return '';
    const maxDimStart = options.maxDim || 900;
    const maxChars = options.maxChars || 680000;
    const keepAlpha = options.keepAlpha !== false;

    if (typeof fileOrDataUrl === 'string') {
      if (!fileOrDataUrl.startsWith('data:image/')) return fileOrDataUrl;
      if (fileOrDataUrl.length <= maxChars) return fileOrDataUrl;
    }

    return new Promise((resolve) => {
      let objectUrl = null;
      const cleanup = () => {
        if (objectUrl) {
          try { URL.revokeObjectURL(objectUrl); } catch {}
          objectUrl = null;
        }
      };

      const img = new Image();
      img.onload = () => {
        try {
          const origW = img.naturalWidth || img.width || 600;
          const origH = img.naturalHeight || img.height || 600;
          const dims = [maxDimStart, 720, 600, 480];
          const qualities = [0.9, 0.82, 0.72, 0.62];
          let best = '';

          for (const targetDim of dims) {
            const scale = Math.min(1, targetDim / Math.max(origW, origH, 1));
            const w = Math.max(1, Math.round(origW * scale));
            const h = Math.max(1, Math.round(origH * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) break;
            ctx.clearRect(0, 0, w, h);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, w, h);

            for (const q of qualities) {
              // image/webp preserves full 8-bit alpha transparency at ~10x smaller size than PNG
              let candidate = canvas.toDataURL('image/webp', q);
              if (!candidate.startsWith('data:image/webp')) {
                candidate = keepAlpha
                  ? canvas.toDataURL('image/png')
                  : canvas.toDataURL('image/jpeg', q);
              }
              best = candidate;
              if (candidate.length <= maxChars) {
                cleanup();
                resolve(candidate);
                return;
              }
              if (candidate.startsWith('data:image/png')) {
                // PNG ignores quality argument, so step down dimension instead
                break;
              }
            }
          }

          cleanup();
          resolve(best || (typeof fileOrDataUrl === 'string' ? fileOrDataUrl : ''));
        } catch {
          cleanup();
          resolve(typeof fileOrDataUrl === 'string' ? fileOrDataUrl : '');
        }
      };

      img.onerror = () => {
        cleanup();
        if (typeof fileOrDataUrl === 'string') {
          resolve(fileOrDataUrl);
        } else {
          const fallbackReader = new FileReader();
          fallbackReader.onload = (ev) => resolve(String(ev.target?.result || ''));
          fallbackReader.onerror = () => resolve('');
          fallbackReader.readAsDataURL(fileOrDataUrl);
        }
      };

      if (typeof fileOrDataUrl === 'string') {
        img.src = fileOrDataUrl;
      } else {
        objectUrl = URL.createObjectURL(fileOrDataUrl);
        img.src = objectUrl;
      }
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

  // Shows a visible warning when a change could not be saved to the shared database
  _reportSyncError(label, err) {
    console.warn(`[CODX sync] ${label} failed:`, err);
    if (String(label).startsWith('Submit')) return;
    const denied = err && (err.code === 'permission-denied' || err.code === 'unauthenticated');
    const message = denied
      ? 'Saved on this device only. Sign out, then sign in again as admin to sync to the database.'
      : 'Saved on this device only. Could not reach the database, please try again.';
    try {
      window.dispatchEvent(new CustomEvent('codx:sync-error', { detail: { message } }));
    } catch {
      // ignore
    }
  }

  // Pushes this browser's current data to the database when the database is still empty
  async syncLocalToCloud() {
    if (!this.isFirebaseReady || !this.db || !this.auth || !this.auth.currentUser) return;
    await this._ensureSeeded('codx_articles', () => this.getLocalArticles());
    await this._ensureSeeded('codx_officers', () => this.getLocalTeam());
    await this._ensureSeeded('frames', () => this.getLocalFrames());
    await this._ensureSeeded('codx_committees', () => this.getLocalTracks());
  }

  _subscribeCollection(listenerKey, colName, storageKey, localGetter, callback, allowEmptyCloud = false) {
    this.listeners[listenerKey].push(callback);
    callback(localGetter());

    let firestoreUnsub = null;
    const detach = () => {
      if (typeof firestoreUnsub === 'function') firestoreUnsub();
      firestoreUnsub = null;
    };
    const attach = () => {
      if (!this.isFirebaseReady || !this.db) return;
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
              this._safeSetLocal(storageKey, items);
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
    };

    // Re-attach the live listener whenever the sign-in state changes (admin-only collections need it)
    let authUnsub = null;
    if (this.auth) {
      authUnsub = onAuthStateChanged(this.auth, () => {
        detach();
        attach();
      });
    } else {
      attach();
    }

    const handleStorage = (e) => {
      if (e.key === storageKey) {
        callback(localGetter());
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      detach();
      if (typeof authUnsub === 'function') authUnsub();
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
    return this._safeGetLocal(STORAGE_KEYS.FRAMES, INITIAL_FRAMES);
  }

  async addFrame(frameData) {
    const current = this.getLocalFrames();
    let overlayUrl = frameData.overlayUrl || '';
    if (overlayUrl && overlayUrl.startsWith('data:image/')) {
      overlayUrl = await this.optimizeImageDataUrl(overlayUrl, {
        maxDim: 900,
        maxChars: 680000,
        keepAlpha: true
      });
    }

    const newFrame = this._cleanDoc({
      ...frameData,
      overlayUrl,
      styleType: overlayUrl ? 'custom-png' : (frameData.styleType || 'neon-apex'),
      id: 'frame-' + Date.now(),
      _order: -Date.now()
    });

    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('frames', () => current);
        await setDoc(doc(this.db, 'frames', newFrame.id), newFrame);
      } catch (err) {
        this._reportSyncError('Add frame', err);
      }
    }

    const updated = [newFrame, ...current];
    this._safeSetLocal(STORAGE_KEYS.FRAMES, updated);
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
        this._reportSyncError('Delete frame', err);
      }
    }

    const updated = current.filter((f) => f.id !== id);
    this._safeSetLocal(STORAGE_KEYS.FRAMES, updated);
    this.listeners.frames.forEach((cb) => cb(updated));
    return true;
  }

  // articles, events & @FEUD.CODX Facebook dispatches
  subscribeArticles(callback) {
    return this._subscribeCollection(
      'articles',
      'codx_articles',
      STORAGE_KEYS.ARTICLES,
      () => this.getLocalArticles(),
      callback
    );
  }

  getLocalArticles() {
    return this._safeGetLocal(STORAGE_KEYS.ARTICLES, INITIAL_ARTICLES);
  }

  async addArticle(data) {
    const current = this.getLocalArticles();
    const nowTs = Date.now();
    let imageUrl = data.imageUrl || '';
    if (imageUrl && imageUrl.startsWith('data:image/')) {
      imageUrl = await this.optimizeImageDataUrl(imageUrl, {
        maxDim: 1100,
        maxChars: 680000,
        keepAlpha: false
      });
    }
    const newArt = this._cleanDoc({
      author: 'CODX FEU Diliman',
      category: 'Announcement',
      badge: '@FEUD.CODX',
      readTime: '2 min read',
      facebookUrl: 'https://www.facebook.com/FEUD.CODX',
      ...data,
      imageUrl,
      id: data.id || 'art-' + nowTs + '-' + Math.floor(Math.random() * 1000),
      _order: typeof data._order === 'number' ? data._order : -nowTs
    });
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('codx_articles', () => current);
        await setDoc(doc(this.db, 'codx_articles', newArt.id), {
          ...newArt,
          createdAt: serverTimestamp()
        });
      } catch (err) {
        this._reportSyncError('Add article', err);
      }
    }
    const updated = [newArt, ...current];
    this._safeSetLocal(STORAGE_KEYS.ARTICLES, updated);
    this.listeners.articles.forEach((cb) => cb(updated));
    return newArt;
  }

  // Parse raw pasted Facebook post caption(s) (blocks separated by `---` or JSON array) into structured articles
  parseFacebookPostsText(rawInput, defaultFbUrl = 'https://www.facebook.com/FEUD.CODX') {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed) return [];

    // Support direct JSON array of post objects
    if (trimmed.startsWith('[')) {
      try {
        const arr = JSON.parse(trimmed);
        if (Array.isArray(arr)) {
          return arr
            .filter((item) => item && (item.title || item.content || item.caption))
            .map((item) => {
              const body = String(item.content || item.caption || item.excerpt || '').trim();
              const firstLine = body.split('\n').map((l) => l.trim()).find(Boolean) || 'CODX Update';
              const autoTags = (body.match(/#[A-Za-z0-9_]+/g) || []).map((t) => t.slice(1)).slice(0, 6);
              return {
                title: String(item.title || firstLine.slice(0, 96)).trim(),
                category: item.category || 'Facebook Post',
                badge: item.badge || '@FEUD.CODX',
                date: item.date || 'DEC 2026',
                location: item.location || '',
                author: item.author || 'CODX FEU Diliman',
                readTime: item.readTime || '2 min read',
                excerpt: item.excerpt || (body.length > 180 ? body.slice(0, 177) + '...' : body || firstLine),
                content: body || item.title,
                imageUrl: item.imageUrl || '',
                tags: Array.isArray(item.tags) && item.tags.length > 0 ? item.tags : (autoTags.length > 0 ? autoTags : ['CODX', 'FEUDiliman']),
                linkUrl: item.linkUrl || '',
                linkLabel: item.linkLabel || 'VIEW DETAILS',
                facebookUrl: item.facebookUrl || item.url || defaultFbUrl
              };
            });
        }
      } catch {
        // fall through to plain-text multi-post parser
      }
    }

    // Plain-text parser: split multiple posts separated by a line containing `---` or `===`
    const blocks = trimmed
      .split(/\n\s*(?:---+|=+)\s*\n/g)
      .map((b) => b.trim())
      .filter(Boolean);

    return blocks.map((block) => {
      const lines = block.split('\n').map((l) => l.trim());
      const nonEmpty = lines.filter(Boolean);

      // Extract optional metadata headers if present (Date:, URL:, Image:, Category:, Title:)
      let explicitTitle = '';
      let explicitDate = '';
      let explicitUrl = '';
      let explicitImage = '';
      let explicitCategory = '';
      let explicitLocation = '';
      const bodyLines = [];

      for (const line of lines) {
        const mTitle = line.match(/^Title\s*:\s*(.+)$/i);
        const mDate = line.match(/^Date\s*:\s*(.+)$/i);
        const mUrl = line.match(/^(?:Facebook\s*URL|Post\s*URL|URL|Link)\s*:\s*(https?:\/\/\S+)$/i);
        const mImg = line.match(/^Image(?:\s*URL)?\s*:\s*(\S+)$/i);
        const mCat = line.match(/^Category\s*:\s*(.+)$/i);
        const mLoc = line.match(/^(?:Location|Venue)\s*:\s*(.+)$/i);

        if (mTitle) explicitTitle = mTitle[1].trim();
        else if (mDate) explicitDate = mDate[1].trim();
        else if (mUrl) explicitUrl = mUrl[1].trim();
        else if (mImg) explicitImage = mImg[1].trim();
        else if (mCat) explicitCategory = mCat[1].trim();
        else if (mLoc) explicitLocation = mLoc[1].trim();
        else bodyLines.push(line);
      }

      const fullText = bodyLines.join('\n').trim() || block;
      const cleanFirstLine = (bodyLines.find((l) => l && !l.startsWith('#')) || nonEmpty[0] || 'CODX Dispatch')
        .replace(/^[[\]*•\s]+/, '')
        .trim();

      const title =
        explicitTitle ||
        (cleanFirstLine.length > 92 ? cleanFirstLine.slice(0, 89) + '...' : cleanFirstLine);

      // Detect Facebook URL anywhere in post text if not explicitly set
      const inlineFbMatch = fullText.match(/https?:\/\/(?:www\.|m\.)?facebook\.com\/\S+/i);
      const fbUrl = explicitUrl || (inlineFbMatch ? inlineFbMatch[0] : defaultFbUrl);

      // Detect category from keywords
      const lower = fullText.toLowerCase();
      let category = explicitCategory || 'Facebook Post';
      if (!explicitCategory) {
        if (lower.includes('hackathon') || lower.includes('competition')) category = 'Hackathon';
        else if (lower.includes('workshop') || lower.includes('seminar') || lower.includes('webinar')) category = 'Workshop';
        else if (lower.includes('assembly') || lower.includes('event') || lower.includes('venue') || lower.includes('register')) category = 'Event';
        else if (lower.includes('recruit') || lower.includes('application') || lower.includes('join')) category = 'Announcement';
      }

      // Extract hashtags into tags
      const hashtags = (fullText.match(/#[A-Za-z0-9_]+/g) || []).map((t) => t.slice(1));
      const uniqueTags = Array.from(new Set(hashtags)).slice(0, 6);
      if (uniqueTags.length === 0) uniqueTags.push('CODX', 'FEUDiliman');

      // Build clean excerpt without trailing hashtag wall
      const summarySource = bodyLines
        .filter((l) => l && !/^#[A-Za-z0-9_\s#]+$/.test(l))
        .slice(explicitTitle ? 0 : 1)
        .join(' ')
        .trim() || fullText;
      const excerpt =
        summarySource.length > 190 ? summarySource.slice(0, 187) + '...' : summarySource;

      const wordCount = fullText.split(/\s+/).filter(Boolean).length;
      const readMins = Math.max(1, Math.round(wordCount / 160));

      return {
        title,
        category,
        badge: '@FEUD.CODX',
        date: explicitDate || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase(),
        location: explicitLocation,
        author: 'CODX FEU Diliman',
        readTime: `${readMins} min read`,
        excerpt,
        content: fullText,
        imageUrl: explicitImage,
        tags: uniqueTags,
        linkUrl: '',
        linkLabel: 'VIEW DETAILS',
        facebookUrl: fbUrl
      };
    });
  }

  // Insert multiple articles / Facebook posts into Firestore one by one in chronological order
  async importArticlesBatch(postsArray) {
    if (!Array.isArray(postsArray) || postsArray.length === 0) return [];
    const inserted = [];
    // Insert from oldest to newest so newest ends up on top (_order: -Date.now())
    const orderedInput = postsArray.slice().reverse();
    let tick = Date.now();
    for (const post of orderedInput) {
      tick += 1;
      const saved = await this.addArticle({
        ...post,
        id: post.id || `codx-fb-${tick}`,
        _order: -tick
      });
      inserted.push(saved);
    }
    return inserted;
  }

  async updateArticle(id, data) {
    const current = this.getLocalArticles();
    const patch = { ...data };
    if (patch.imageUrl && String(patch.imageUrl).startsWith('data:image/')) {
      patch.imageUrl = await this.optimizeImageDataUrl(patch.imageUrl, {
        maxDim: 1100,
        maxChars: 680000,
        keepAlpha: false
      });
    }
    const updated = current.map((a) => (a.id === id ? this._cleanDoc({ ...a, ...patch }) : a));
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('codx_articles', () => current);
        const target = updated.find((a) => a.id === id) || this._cleanDoc(patch);
        await setDoc(doc(this.db, 'codx_articles', id), target, { merge: true });
      } catch (err) {
        this._reportSyncError('Update article', err);
      }
    }
    this._safeSetLocal(STORAGE_KEYS.ARTICLES, updated);
    this.listeners.articles.forEach((cb) => cb(updated));
    return true;
  }

  async deleteArticle(id) {
    const current = this.getLocalArticles();
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('codx_articles', () => current);
        await deleteDoc(doc(this.db, 'codx_articles', id));
      } catch (err) {
        this._reportSyncError('Delete article', err);
      }
    }
    const updated = current.filter((a) => a.id !== id);
    this._safeSetLocal(STORAGE_KEYS.ARTICLES, updated);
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
    return this._safeGetLocal(STORAGE_KEYS.TEAM, INITIAL_TEAM);
  }

  async addTeamMember(data) {
    const current = this.getLocalTeam();
    let avatar = data.avatar || null;
    if (avatar && String(avatar).startsWith('data:image/')) {
      avatar = await this.optimizeImageDataUrl(avatar, {
        maxDim: 512,
        maxChars: 450000,
        keepAlpha: true
      });
    }
    const newMember = this._cleanDoc({
      ...data,
      avatar,
      id: 'team-' + Date.now(),
      _order: current.length + 1
    });
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('codx_officers', () => current);
        await setDoc(doc(this.db, 'codx_officers', newMember.id), newMember);
      } catch (err) {
        this._reportSyncError('Add team member', err);
      }
    }
    const updated = [...current, newMember];
    this._safeSetLocal(STORAGE_KEYS.TEAM, updated);
    this.listeners.team.forEach((cb) => cb(updated));
    return newMember;
  }

  async updateTeamMember(id, data) {
    const current = this.getLocalTeam();
    const patch = { ...data };
    if (patch.avatar && String(patch.avatar).startsWith('data:image/')) {
      patch.avatar = await this.optimizeImageDataUrl(patch.avatar, {
        maxDim: 512,
        maxChars: 450000,
        keepAlpha: true
      });
    }
    const updated = current.map((m) => (m.id === id ? this._cleanDoc({ ...m, ...patch }) : m));
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('codx_officers', () => current);
        const target = updated.find((m) => m.id === id) || this._cleanDoc(patch);
        await setDoc(doc(this.db, 'codx_officers', id), target, { merge: true });
      } catch (err) {
        this._reportSyncError('Update team member', err);
      }
    }
    this._safeSetLocal(STORAGE_KEYS.TEAM, updated);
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
        this._reportSyncError('Delete team member', err);
      }
    }
    const updated = current.filter((m) => m.id !== id);
    this._safeSetLocal(STORAGE_KEYS.TEAM, updated);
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
    return this._safeGetLocal(STORAGE_KEYS.TRACKS, INITIAL_TRACKS);
  }

  async addTrack(trackData) {
    const current = this.getLocalTracks();
    const newTrack = this._cleanDoc({
      ...trackData,
      id: 'track-' + Date.now(),
      _order: current.length + 1
    });
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('codx_committees', () => current);
        await setDoc(doc(this.db, 'codx_committees', newTrack.id), newTrack);
      } catch (err) {
        this._reportSyncError('Add track', err);
      }
    }
    const updated = [...current, newTrack];
    this._safeSetLocal(STORAGE_KEYS.TRACKS, updated);
    this.listeners.tracks.forEach((cb) => cb(updated));
    return newTrack;
  }

  async updateTrack(id, data) {
    const current = this.getLocalTracks();
    const updated = current.map((t) => (t.id === id ? this._cleanDoc({ ...t, ...data }) : t));
    if (this.isFirebaseReady && this.db) {
      try {
        await this._ensureSeeded('codx_committees', () => current);
        const target = updated.find((t) => t.id === id) || this._cleanDoc(data);
        await setDoc(doc(this.db, 'codx_committees', id), target, { merge: true });
      } catch (err) {
        this._reportSyncError('Update track', err);
      }
    }
    this._safeSetLocal(STORAGE_KEYS.TRACKS, updated);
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
        this._reportSyncError('Delete track', err);
      }
    }
    const updated = current.filter((t) => t.id !== id);
    this._safeSetLocal(STORAGE_KEYS.TRACKS, updated);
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
    return this._safeGetLocal(STORAGE_KEYS.APPLICATIONS, INITIAL_APPLICATIONS);
  }

  async submitApplication(appData) {
    const newApp = this._cleanDoc({
      ...appData,
      id: 'app-' + Date.now(),
      status: appData.status || 'pending',
      createdAt: appData.createdAt || new Date().toISOString(),
      _order: -Date.now()
    });

    if (this.isFirebaseReady && this.db) {
      try {
        await setDoc(doc(this.db, 'applications', newApp.id), {
          ...newApp,
          createdAt: serverTimestamp()
        });
      } catch (err) {
        this._reportSyncError('Submit application', err);
      }
    }

    const current = this.getLocalApplications();
    const updated = [newApp, ...current];
    this._safeSetLocal(STORAGE_KEYS.APPLICATIONS, updated);
    this.listeners.applications.forEach((cb) => cb(updated));
    return newApp;
  }

  async updateApplicationStatus(id, status) {
    if (this.isFirebaseReady && this.db) {
      try {
        await setDoc(doc(this.db, 'applications', id), { status }, { merge: true });
      } catch (err) {
        this._reportSyncError('Update application status', err);
      }
    }
    const current = this.getLocalApplications();
    const updated = current.map((a) => (a.id === id ? { ...a, status } : a));
    this._safeSetLocal(STORAGE_KEYS.APPLICATIONS, updated);
    this.listeners.applications.forEach((cb) => cb(updated));
    return true;
  }

  async deleteApplication(id) {
    if (this.isFirebaseReady && this.db) {
      try {
        await deleteDoc(doc(this.db, 'applications', id));
      } catch (err) {
        this._reportSyncError('Delete application', err);
      }
    }
    const current = this.getLocalApplications();
    const updated = current.filter((a) => a.id !== id);
    this._safeSetLocal(STORAGE_KEYS.APPLICATIONS, updated);
    this.listeners.applications.forEach((cb) => cb(updated));
    return true;
  }

  // admin auth
  async loginAdmin(username, password) {
    const cleanUser = (username || '').trim();
    const isAdminAlias = cleanUser.toUpperCase() === 'CODXADMIN';
    const email = isAdminAlias ? ADMIN_EMAIL : cleanUser;

    if (!email.includes('@') || !password) {
      return { success: false, error: 'Invalid admin username or password.' };
    }

    if (!this.isFirebaseReady || !this.auth) {
      return { success: false, error: 'Cannot reach the database. Check your connection and try again.' };
    }

    try {
      const userCredential = await signInWithEmailAndPassword(this.auth, email, password);
      const adminUser = {
        username: isAdminAlias ? 'CODXADMIN' : userCredential.user.email,
        email: userCredential.user.email,
        uid: userCredential.user.uid,
        provider: 'firebase'
      };
      sessionStorage.setItem(STORAGE_KEYS.ADMIN_SESSION, JSON.stringify(adminUser));
      // Upload anything already saved on this browser so every device sees the same data
      this.syncLocalToCloud().catch(() => {});
      return { success: true, user: adminUser };
    } catch (err) {
      if (err && err.code === 'auth/network-request-failed') {
        return { success: false, error: 'Network error. Check your connection and try again.' };
      }
      if (err && err.code === 'auth/too-many-requests') {
        return { success: false, error: 'Too many attempts. Please wait a few minutes and try again.' };
      }
      return { success: false, error: 'Invalid admin username or password.' };
    }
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
    this._safeSetLocal(STORAGE_KEYS.ARTICLES, INITIAL_ARTICLES);
    this._safeSetLocal(STORAGE_KEYS.TEAM, INITIAL_TEAM);
    this._safeSetLocal(STORAGE_KEYS.FRAMES, INITIAL_FRAMES);
    this._safeSetLocal(STORAGE_KEYS.TRACKS, INITIAL_TRACKS);
    this._safeSetLocal(STORAGE_KEYS.APPLICATIONS, INITIAL_APPLICATIONS);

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
        resetCol('codx_articles', INITIAL_ARTICLES),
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
