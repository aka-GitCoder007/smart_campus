import { apiFetch } from '../services/apiClient.js';

const STORAGE_KEY = 'smart_campus_assistant_v1';

const ROLE_CONFIG = {
  student: {
    label: 'Student',
    welcome: 'Hi! I am the Smart Campus Assistant. Ask me about your attendance, marks, timetable, subjects, announcements, support tickets, or profile.',
    suggestions: [
      'How do I check my attendance?',
      'Where are my marks and results?',
      'Show my class timetable',
      'How do I raise a support ticket?'
    ],
    intents: [
      {
        keywords: ['attendance', 'absent', 'present', 'percentage', 'shortage', 'classes attended'],
        reply: 'You can view your subject-wise attendance percentage, session logs, and threshold status in the Attendance section.',
        route: '#/student/attendance',
        linkLabel: 'Open Attendance'
      },
      {
        keywords: ['marks', 'mark', 'result', 'results', 'grade', 'grades', 'score', 'exam', 'assessment', 'cgpa'],
        reply: 'Published assessment marks, maximum scores, and subject-wise results are available under Academics.',
        route: '#/student/academics',
        linkLabel: 'Open Academics'
      },
      {
        keywords: ['timetable', 'schedule', 'routine', 'slot', 'class time', 'today'],
        reply: 'Your weekly class timetable and room schedule can be viewed inside the Academics portal.',
        route: '#/student/academics',
        linkLabel: 'View Timetable'
      },
      {
        keywords: ['subject', 'subjects', 'course', 'courses', 'enrolled', 'syllabus', 'credits'],
        reply: 'Your enrolled subjects, credits, and assigned faculty details are listed under Academics.',
        route: '#/student/academics',
        linkLabel: 'View Subjects'
      },
      {
        keywords: ['announcement', 'announcements', 'notice', 'notices', 'circular', 'news', 'update'],
        reply: 'Campus and class announcements are posted in the Announcements feed, where you can also mark notices as read.',
        route: '#/student/announcements',
        linkLabel: 'Open Announcements'
      },
      {
        keywords: ['support', 'ticket', 'tickets', 'helpdesk', 'complaint', 'issue', 'problem'],
        reply: 'Need help from administration? You can submit a new support ticket and track replies in Student Support.',
        route: '#/student/support',
        linkLabel: 'Open Student Support'
      },
      {
        keywords: ['profile', 'roll', 'details', 'account', 'password', 'settings', 'theme'],
        reply: 'View your student profile details in My Profile, or update theme/accessibility and change your password in Settings.',
        route: '#/student/profile',
        linkLabel: 'Open My Profile'
      }
    ],
    fallback: 'I can help you navigate Student Attendance, Marks & Results, Timetable, Subjects, Announcements, Student Support, and My Profile. Try asking about one of those or pick a suggestion below.'
  },
  faculty: {
    label: 'Faculty',
    welcome: 'Hello! I am the Smart Campus Assistant. Ask me about your assigned classes, student directory, marking attendance, assessments & marks, announcements, or profile.',
    suggestions: [
      'How do I mark attendance?',
      'Where do I enter and publish marks?',
      'Show my assigned classes',
      'How do I post an announcement?'
    ],
    intents: [
      {
        keywords: ['class', 'classes', 'assigned', 'teaching', 'timetable', 'schedule', 'workload'],
        reply: 'Your assigned subjects, sections, enrolled counts, and weekly teaching schedule are in My Classes.',
        route: '#/faculty/classes',
        linkLabel: 'Open My Classes'
      },
      {
        keywords: ['student', 'students', 'directory', 'roster', 'enrolled', 'list'],
        reply: 'You can browse and search students enrolled in your assigned classes in the Student Directory.',
        route: '#/faculty/students',
        linkLabel: 'Open Student Directory'
      },
      {
        keywords: ['attendance', 'mark attendance', 'present', 'absent', 'session', 'roll call'],
        reply: 'Select a subject, date, and session slot to record or update student attendance under Mark Attendance.',
        route: '#/faculty/attendance',
        linkLabel: 'Open Mark Attendance'
      },
      {
        keywords: ['assessment', 'assessments', 'marks', 'mark', 'grade', 'grades', 'publish', 'exam', 'result'],
        reply: 'Create assessments, enter student marks (leaving ungraded entries blank as Missing), and publish results in Marks and Results.',
        route: '#/faculty/marks',
        linkLabel: 'Open Marks & Results'
      },
      {
        keywords: ['announcement', 'announcements', 'notice', 'notices', 'broadcast', 'publish'],
        reply: 'Draft, edit, and publish class or campus announcements from the Faculty Announcements page.',
        route: '#/faculty/announcements',
        linkLabel: 'Open Announcements'
      },
      {
        keywords: ['profile', 'office', 'details', 'password', 'account', 'hours'],
        reply: 'You can review your faculty details and update contact info or office hours in Faculty Profile.',
        route: '#/faculty/profile',
        linkLabel: 'Open Faculty Profile'
      }
    ],
    fallback: 'I can guide you to My Classes, Student Directory, Mark Attendance, Marks and Results, Announcements, and Faculty Profile. Try asking about one of those!'
  },
  admin: {
    label: 'Admin',
    welcome: 'Welcome! I am the Smart Campus Assistant. Ask me about managing students, faculty, departments, courses, subjects, timetables, tickets, or system settings.',
    suggestions: [
      'Where do I approve or manage students?',
      'How do I add or assign faculty?',
      'Where are courses, subjects & timetables?',
      'How do I update system settings?'
    ],
    intents: [
      {
        keywords: ['student', 'students', 'approve', 'approval', 'provisional', 'admission', 'enroll', 'enrollment'],
        reply: 'Create, edit, approve provisional registrations, enroll, or archive students in Student Management.',
        route: '#/admin/students',
        linkLabel: 'Open Student Management'
      },
      {
        keywords: ['faculty', 'teacher', 'teachers', 'professor', 'staff', 'assign'],
        reply: 'Add faculty members, update profiles, and assign subjects/sections in Faculty Management.',
        route: '#/admin/faculty',
        linkLabel: 'Open Faculty Management'
      },
      {
        keywords: ['department', 'departments', 'dept', 'hod', 'structure'],
        reply: 'Create and manage academic departments and department codes in Departments.',
        route: '#/admin/departments',
        linkLabel: 'Open Departments'
      },
      {
        keywords: ['course', 'courses', 'program', 'degree'],
        reply: 'Manage degree courses and semester structures inside Academic Management.',
        route: '#/admin/academics',
        linkLabel: 'Open Academic Management'
      },
      {
        keywords: ['subject', 'subjects', 'curriculum', 'credits'],
        reply: 'Create and edit subjects linked to departments and courses in Academic Management.',
        route: '#/admin/academics',
        linkLabel: 'Open Academic Management'
      },
      {
        keywords: ['timetable', 'schedule', 'slot', 'room', 'conflict'],
        reply: 'Configure weekly class timetable slots, rooms, and faculty schedules in Academic Management.',
        route: '#/admin/academics',
        linkLabel: 'Open Timetables'
      },
      {
        keywords: ['ticket', 'tickets', 'support', 'complaint', 'resolve', 'helpdesk'],
        reply: 'Review, reply to, and resolve student support tickets in Support Ticket Management.',
        route: '#/admin/tickets',
        linkLabel: 'Open Support Tickets'
      },
      {
        keywords: ['setting', 'settings', 'config', 'configuration', 'policy', 'threshold', 'registration'],
        reply: 'Configure attendance thresholds, self-registration policies, and institution settings in Admin Settings.',
        route: '#/admin/settings',
        linkLabel: 'Open Admin Settings'
      }
    ],
    fallback: 'I can help you navigate Students, Faculty, Departments, Courses, Subjects, Timetables, Support Tickets, and Admin Settings. Pick a suggestion below or ask about any of these areas.'
  },
  guest: {
    label: 'Guest',
    welcome: 'Hi! I am the Smart Campus Assistant. Sign in to access your Student, Faculty, or Admin portal, or ask me about login, registration, or password recovery.',
    suggestions: [
      'How do I sign in?',
      'How can a student register?',
      'I forgot my password'
    ],
    intents: [
      {
        keywords: ['login', 'sign in', 'signin', 'account', 'portal', 'demo'],
        reply: 'Choose your role (Student, Faculty, or Admin) and enter your institutional email and password on the Sign In page.',
        route: '#/auth/login',
        linkLabel: 'Go to Sign In'
      },
      {
        keywords: ['register', 'registration', 'signup', 'sign up', 'new student', 'create account'],
        reply: 'New students can submit a registration request with their department and course on the Registration page.',
        route: '#/auth/register',
        linkLabel: 'Open Registration'
      },
      {
        keywords: ['forgot', 'reset', 'password', 'recover', 'locked'],
        reply: 'You can request a password reset token using your registered email on the Forgot Password page.',
        route: '#/auth/forgot-password',
        linkLabel: 'Reset Password'
      }
    ],
    fallback: 'Please sign in first for portal-specific help, or ask about Sign In, Student Registration, or Password Recovery.'
  }
};

const GREETING_WORDS = ['hi', 'hello', 'hey', 'greetings', 'good morning', 'good afternoon', 'good evening', 'howdy', 'help', 'what can you do'];

const state = {
  mounted: false,
  open: false,
  loading: false,
  suggestionsOpen: false,
  role: 'guest',
  userName: '',
  messages: []
};

let els = null;

function loadHistory(role) {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.role === role && Array.isArray(parsed.messages)) {
      return parsed.messages;
    }
  } catch {
    // Ignore storage parse failures
  }
  return null;
}

function saveHistory() {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
      role: state.role,
      messages: state.messages.slice(-40)
    }));
  } catch {
    // Ignore quota errors
  }
}

function getConfig() {
  return ROLE_CONFIG[state.role] || ROLE_CONFIG.guest;
}

function seedWelcomeIfEmpty() {
  if (state.messages.length === 0) {
    const cfg = getConfig();
    const greetingPrefix = state.userName ? `Hi ${state.userName.split(' ')[0]}! ` : '';
    const welcomeText = state.userName
      ? `${greetingPrefix}${cfg.welcome.replace(/^(Hi!|Hello!|Welcome!)\s*/i, '')}`
      : cfg.welcome;
    state.messages.push({ sender: 'bot', text: welcomeText });
    saveHistory();
  }
}

function normalizeQuery(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function generateReply(rawText) {
  const q = normalizeQuery(rawText);
  const cfg = getConfig();

  if (!q) {
    return { text: 'Please type a question or pick one of the suggested topics below.' };
  }

  let bestIntent = null;
  let bestScore = 0;
  for (const intent of cfg.intents) {
    let score = 0;
    for (const kw of intent.keywords) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(q)) {
        score += kw.includes(' ') ? 3 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIntent = intent;
    }
  }

  if (bestIntent) {
    return {
      text: bestIntent.reply,
      route: bestIntent.route,
      linkLabel: bestIntent.linkLabel
    };
  }

  const isGreeting = GREETING_WORDS.some((g) => q === g || q.startsWith(g + ' ') || q.endsWith(' ' + g));
  if (isGreeting) {
    return { text: cfg.welcome };
  }

  return null;
}

function renderMessages() {
  if (!els) return;
  els.messages.textContent = '';

  for (const msg of state.messages) {
    const row = document.createElement('div');
    row.className = `sc-chat-row sc-chat-row-${msg.sender}`;

    const bubble = document.createElement('div');
    bubble.className = `sc-chat-bubble sc-chat-bubble-${msg.sender}`;

    if (msg.sender === 'bot' && msg.isAi) {
      const aiBadge = document.createElement('span');
      aiBadge.className = 'sc-chat-ai-badge';
      aiBadge.textContent = 'AI';
      bubble.appendChild(aiBadge);
    }

    const textEl = document.createElement('p');
    textEl.className = 'sc-chat-text';
    textEl.textContent = msg.text;
    bubble.appendChild(textEl);

    if (msg.sender === 'bot' && msg.route && msg.linkLabel) {
      const link = document.createElement('a');
      link.className = 'sc-chat-link';
      link.href = msg.route;
      link.textContent = msg.linkLabel;
      bubble.appendChild(link);
    }

    row.appendChild(bubble);
    els.messages.appendChild(row);
  }

  if (state.loading) {
    const typingRow = document.createElement('div');
    typingRow.className = 'sc-chat-row sc-chat-row-bot';
    const typingBubble = document.createElement('div');
    typingBubble.className = 'sc-chat-bubble sc-chat-bubble-bot sc-chat-typing';
    typingBubble.textContent = 'Thinking...';
    typingRow.appendChild(typingBubble);
    els.messages.appendChild(typingRow);
  }

  els.messages.scrollTop = els.messages.scrollHeight;
}

function renderSuggestions() {
  if (!els) return;
  const cfg = getConfig();
  els.suggestions.textContent = '';

  for (const question of cfg.suggestions) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'sc-chat-chip';
    chip.textContent = question;
    chip.addEventListener('click', () => handleUserMessage(question));
    els.suggestions.appendChild(chip);
  }
}

function setSuggestionsOpen(nextOpen) {
  state.suggestionsOpen = Boolean(nextOpen);
  if (!els) return;
  els.suggestions.hidden = !state.suggestionsOpen;
  els.quickToggle.setAttribute('aria-expanded', state.suggestionsOpen ? 'true' : 'false');
  els.quickToggle.classList.toggle('is-open', state.suggestionsOpen);
}

async function handleUserMessage(rawText) {
  const text = rawText.trim();
  if (!text || state.loading) return;
  if (state.suggestionsOpen) setSuggestionsOpen(false);

  state.messages.push({ sender: 'user', text });
  const ruleReply = generateReply(text);

  if (ruleReply) {
    state.messages.push({
      sender: 'bot',
      text: ruleReply.text,
      route: ruleReply.route || null,
      linkLabel: ruleReply.linkLabel || null
    });
    saveHistory();
    renderMessages();
    return;
  }

  state.loading = true;
  if (els) {
    els.input.disabled = true;
    els.sendBtn.disabled = true;
  }
  renderMessages();

  const shortHistory = state.messages
    .slice(-5, -1)
    .map((m) => ({ sender: m.sender, text: m.text }));

  try {
    const res = await apiFetch('/chatbot/ask', {
      method: 'POST',
      body: { message: text, history: shortHistory }
    });
    if (res.ok && res.data?.reply) {
      state.messages.push({
        sender: 'bot',
        text: res.data.reply,
        isAi: true
      });
    } else {
      state.messages.push({
        sender: 'bot',
        text: getConfig().fallback
      });
    }
  } catch {
    state.messages.push({
      sender: 'bot',
      text: getConfig().fallback
    });
  } finally {
    state.loading = false;
    if (els) {
      els.input.disabled = false;
      els.sendBtn.disabled = false;
      els.input.focus();
    }
    saveHistory();
    renderMessages();
  }
}

function setOpen(nextOpen) {
  state.open = Boolean(nextOpen);
  if (!els) return;
  els.window.hidden = !state.open;
  els.toggle.setAttribute('aria-expanded', state.open ? 'true' : 'false');
  if (state.open) {
    if (state.loading) {
      const typingRow = document.createElement('div');
      typingRow.className = 'sc-chat-row sc-chat-row-bot';
      const typingBubble = document.createElement('div');
      typingBubble.className = 'sc-chat-bubble sc-chat-bubble-bot sc-chat-typing';
      typingBubble.textContent = 'Thinking...';
      typingRow.appendChild(typingBubble);
      els.messages.appendChild(typingRow);
    }

    els.messages.scrollTop = els.messages.scrollHeight;
    els.input.focus();
  }
}

function mountChatbot() {
  if (state.mounted || typeof document === 'undefined') return;
  state.mounted = true;

  const root = document.createElement('div');
  root.id = 'sc-chatbot-root';
  root.className = 'sc-chatbot-root';

  root.innerHTML = `
    <div id="sc-chatbot-window" class="sc-chatbot-window" role="dialog" aria-label="Smart Campus Assistant" hidden>
      <div class="sc-chatbot-header">
        <div class="sc-chatbot-title-wrap">
          <span class="sc-chatbot-avatar" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
          </span>
          <div>
            <div class="sc-chatbot-title">Smart Campus Assistant</div>
            <div class="sc-chatbot-subtitle"><span id="sc-chatbot-role-badge" class="sc-chatbot-role-badge">Guest</span></div>
          </div>
        </div>
        <div class="sc-chatbot-actions">
          <button type="button" id="sc-chatbot-clear" class="sc-chatbot-icon-btn" title="Clear chat" aria-label="Clear chat">Clear</button>
          <button type="button" id="sc-chatbot-close" class="sc-chatbot-icon-btn" title="Close assistant" aria-label="Close assistant">✕</button>
        </div>
      </div>
      <div id="sc-chatbot-messages" class="sc-chatbot-messages" aria-live="polite"></div>
      <div class="sc-chatbot-quick-wrap">
        <button type="button" id="sc-chatbot-quick-toggle" class="sc-chatbot-quick-toggle" aria-expanded="false" aria-controls="sc-chatbot-suggestions">
          <span>Quick Questions</span>
          <span class="sc-chatbot-quick-chevron" aria-hidden="true">▾</span>
        </button>
        <div id="sc-chatbot-suggestions" class="sc-chatbot-suggestions" aria-label="Suggested questions" hidden></div>
      </div>
      <form id="sc-chatbot-form" class="sc-chatbot-form">
        <input id="sc-chatbot-input" class="sc-chatbot-input" type="text" placeholder="Ask about attendance, marks, classes..." autocomplete="off" maxlength="240" aria-label="Ask a question" />
        <button id="sc-chatbot-send" class="sc-chatbot-send" type="submit">Send</button>
      </form>
    </div>
    <button type="button" id="sc-chatbot-toggle" class="sc-chatbot-toggle" aria-expanded="false" aria-controls="sc-chatbot-window" aria-label="Open Smart Campus Assistant">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
      <span class="sc-chatbot-toggle-label">Assistant</span>
    </button>
  `;

  document.body.appendChild(root);

  els = {
    root,
    window: root.querySelector('#sc-chatbot-window'),
    roleBadge: root.querySelector('#sc-chatbot-role-badge'),
    messages: root.querySelector('#sc-chatbot-messages'),
    quickToggle: root.querySelector('#sc-chatbot-quick-toggle'),
    suggestions: root.querySelector('#sc-chatbot-suggestions'),
    form: root.querySelector('#sc-chatbot-form'),
    input: root.querySelector('#sc-chatbot-input'),
    sendBtn: root.querySelector('#sc-chatbot-send'),
    clearBtn: root.querySelector('#sc-chatbot-clear'),
    closeBtn: root.querySelector('#sc-chatbot-close'),
    toggle: root.querySelector('#sc-chatbot-toggle')
  };

  els.toggle.addEventListener('click', () => setOpen(!state.open));
  els.closeBtn.addEventListener('click', () => setOpen(false));
  els.quickToggle.addEventListener('click', () => setSuggestionsOpen(!state.suggestionsOpen));
  els.input.addEventListener('input', () => {
    if (state.suggestionsOpen) setSuggestionsOpen(false);
  });
  els.clearBtn.addEventListener('click', () => {
    state.messages = [];
    seedWelcomeIfEmpty();
    renderMessages();
  });

  els.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = els.input.value;
    if (!val.trim()) return;
    els.input.value = '';
    handleUserMessage(val);
  });
}

export function syncChatbot(user = null) {
  mountChatbot();
  const nextRole = user?.role && ROLE_CONFIG[user.role] ? user.role : 'guest';
  const nextName = user?.name || '';
  const roleChanged = nextRole !== state.role;

  state.role = nextRole;
  state.userName = nextName;

  if (roleChanged) {
    state.messages = loadHistory(nextRole) || [];
  } else if (state.messages.length === 0) {
    state.messages = loadHistory(nextRole) || [];
  }

  seedWelcomeIfEmpty();
  els.roleBadge.textContent = `${getConfig().label} Mode`;
  renderSuggestions();
  renderMessages();
}

