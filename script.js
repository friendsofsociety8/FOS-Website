/* =============================================
   FRIENDS OF SOCIETY — Main Script
   Handles: nav toggle, copyright year, contact
   form mailto, community registration/login,
   article submission, admin dashboard.
   Storage: localStorage (client-side only).
   Replace localStorage with a backend API
   when deploying to production.
   ============================================= */

/* ------------------------------------
   ADMIN CREDENTIALS
   *** Change these before deployment ***
   ------------------------------------ */
const ADMIN_CREDENTIALS = [
  { email: 'admin@fos.org', password: 'fos2024admin', name: 'FOS Admin' },
  // Add more admin accounts here:
  // { email: 'chair@fos.org', password: 'yourpassword', name: 'Abigael Hawii' },
];

/* ------------------------------------
   STORAGE KEYS
   ------------------------------------ */
const KEYS = {
  members:     'fos_members',       // registered community members
  session:     'fos_session',       // current logged-in member
  adminSess:   'fos_admin_session', // current logged-in admin
  articles:    'fos_articles',      // community article submissions
  programs:    'fos_admin_programs',// admin-posted programs
  events:      'fos_admin_events',  // admin-posted events
};

/* ------------------------------------
   HELPERS
   ------------------------------------ */
function getStore(key) {
  try { return JSON.parse(localStorage.getItem(key)) || []; }
  catch { return []; }
}
function setStore(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}
function getObj(key) {
  try { return JSON.parse(localStorage.getItem(key)) || null; }
  catch { return null; }
}
function setObj(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}
function clearKey(key) {
  localStorage.removeItem(key);
}
function escapeHtml(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str || ''));
  return div.innerHTML;
}
function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-KE', { year: 'numeric', month: 'long', day: 'numeric' });
}
function showMsg(el, text, isError) {
  if (!el) return;
  el.style.color = isError ? '#c0392b' : '#27ae60';
  el.textContent = text;
}

/* ------------------------------------
   DOM READY
   ------------------------------------ */
document.addEventListener('DOMContentLoaded', () => {

  // 1. Copyright year
  const yearSpan = document.getElementById('year');
  if (yearSpan) yearSpan.textContent = new Date().getFullYear();

  // 2. Mobile nav toggle
  initNavToggle();

  // 3. Page-specific logic
  const page = window.location.pathname.split('/').pop() || 'index.html';

  if (page === 'contact.html' || page === 'index.html') {
    initContactForm();
  }
  if (page === 'get-involved.html') {
    initGetInvolved();
  }
  if (page === 'impact.html') {
    initImpactPage();
  }
  if (page === 'programs.html') {
    initProgramsPage();
  }
  if (page === 'admin.html') {
    initAdminPage();
  }
});

/* ------------------------------------
   NAV TOGGLE (mobile)
   ------------------------------------ */
function initNavToggle() {
  const menuToggle = document.getElementById('menuToggle');
  const navigation = document.getElementById('navigation');
  if (!menuToggle || !navigation) return;

  menuToggle.addEventListener('click', () => {
    const expanded = menuToggle.getAttribute('aria-expanded') === 'true';
    menuToggle.setAttribute('aria-expanded', String(!expanded));
    navigation.classList.toggle('open');
  });

  navigation.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      if (navigation.classList.contains('open')) {
        navigation.classList.remove('open');
        menuToggle.setAttribute('aria-expanded', 'false');
      }
    });
  });
}

/* ------------------------------------
   CONTACT FORM (mailto handler)
   Used on contact.html
   ------------------------------------ */
function initContactForm() {
  const form = document.getElementById('contactForm');
  const msg  = document.getElementById('formMessage');
  if (!form) return;

  form.addEventListener('submit', e => {
    e.preventDefault();
    const name     = (document.getElementById('name')     || {}).value?.trim();
    const email    = (document.getElementById('email')    || {}).value?.trim();
    const interest = (document.getElementById('interest') || {}).value;
    const message  = (document.getElementById('message')  || {}).value?.trim();

    if (!name || !email || !interest || !message) {
      showMsg(msg, 'Please complete all required fields.', true);
      return;
    }

    const recipient = 'ofsocietyfriends@gmail.com';
    const subject   = encodeURIComponent(`FOS Enquiry: ${interest} - ${name}`);
    const body      = encodeURIComponent(
      `Name: ${name}\nEmail: ${email}\nInterest: ${interest}\n\nMessage:\n${message}`
    );
    window.location.href = `mailto:${recipient}?subject=${subject}&body=${body}`;
    showMsg(msg, 'Opening your email client to send the enquiry…', false);
  });
}

/* ------------------------------------
   GET INVOLVED PAGE
   Registration + Login + Sign Out
   ------------------------------------ */
function initGetInvolved() {
  const tabRegister   = document.getElementById('tab-register');
  const tabLogin      = document.getElementById('tab-login');
  const panelRegister = document.getElementById('panel-register');
  const panelLogin    = document.getElementById('panel-login');
  const panelWelcome  = document.getElementById('panel-welcome');

  // Check if already signed in
  const session = getObj(KEYS.session);
  if (session) {
    showWelcomePanel(session);
    return;
  }

  // Tab switching
  function switchTab(active, inactive, activePanel, inactivePanel) {
    active.classList.add('active');
    active.setAttribute('aria-selected', 'true');
    inactive.classList.remove('active');
    inactive.setAttribute('aria-selected', 'false');
    activePanel.classList.remove('hidden');
    inactivePanel.classList.add('hidden');
  }

  tabRegister?.addEventListener('click', () =>
    switchTab(tabRegister, tabLogin, panelRegister, panelLogin));
  tabLogin?.addEventListener('click', () =>
    switchTab(tabLogin, tabRegister, panelLogin, panelRegister));

  // Registration
  const registerForm = document.getElementById('registerForm');
  const regMsg       = document.getElementById('registerMessage');

  registerForm?.addEventListener('submit', e => {
    e.preventDefault();
    const name      = document.getElementById('regName')?.value.trim();
    const email     = document.getElementById('regEmail')?.value.trim().toLowerCase();
    const phone     = document.getElementById('regPhone')?.value.trim();
    const newsletter = document.getElementById('regNewsletter')?.checked || false;

    if (!name || !email || !phone) {
      showMsg(regMsg, 'Please fill in all required fields.', true);
      return;
    }
    if (!isValidEmail(email)) {
      showMsg(regMsg, 'Please enter a valid email address.', true);
      return;
    }

    const members = getStore(KEYS.members);
    if (members.find(m => m.email === email)) {
      showMsg(regMsg, 'This email is already registered. Please sign in instead.', true);
      return;
    }

    const member = {
      id:         Date.now(),
      name,
      email,
      phone,
      newsletter,
      registeredAt: new Date().toISOString(),
    };
    members.push(member);
    setStore(KEYS.members, members);
    setObj(KEYS.session, member);

    showWelcomePanel(member);
  });

  // Login
  const loginForm = document.getElementById('loginForm');
  const loginMsg  = document.getElementById('loginMessage');

  loginForm?.addEventListener('submit', e => {
    e.preventDefault();
    const email = document.getElementById('loginEmail')?.value.trim().toLowerCase();
    if (!email) {
      showMsg(loginMsg, 'Please enter your email address.', true);
      return;
    }

    const members = getStore(KEYS.members);
    const member  = members.find(m => m.email === email);
    if (!member) {
      showMsg(loginMsg,
        'No account found for that email. Please register first.', true);
      return;
    }

    setObj(KEYS.session, member);
    showWelcomePanel(member);
  });

  function showWelcomePanel(member) {
    if (panelRegister) panelRegister.classList.add('hidden');
    if (panelLogin)    panelLogin.classList.add('hidden');
    if (panelWelcome)  panelWelcome.classList.remove('hidden');
    if (tabRegister)   tabRegister.classList.add('hidden');
    if (tabLogin)      tabLogin.classList.add('hidden');

    const welcomeName = document.getElementById('welcomeName');
    if (welcomeName) welcomeName.textContent = member.name;

    const note = document.getElementById('welcomeNewsletterNote');
    if (note) {
      note.textContent = member.newsletter
        ? '✓ You are subscribed to the FOS newsletter and will receive updates about new programs and events.'
        : 'You are not subscribed to the newsletter. Contact us if you'd like to subscribe.';
    }
  }

  // Sign out
  const signOutBtn = document.getElementById('signOutBtn');
  signOutBtn?.addEventListener('click', () => {
    clearKey(KEYS.session);
    window.location.reload();
  });
}

/* ------------------------------------
   IMPACT PAGE
   Load published articles + submission form
   ------------------------------------ */
function initImpactPage() {
  renderPublishedArticles();
  initArticleSubmitForm();
}

function renderPublishedArticles() {
  const grid  = document.getElementById('articlesGrid');
  const noMsg = document.getElementById('noArticlesMsg');
  if (!grid) return;

  const articles = getStore(KEYS.articles).filter(a => a.status === 'approved');

  if (!articles.length) {
    // Show the empty-state placeholder
    if (noMsg) noMsg.style.display = 'block';
    return;
  }

  // Hide the placeholder and render approved articles
  if (noMsg) noMsg.style.display = 'none';

  articles.forEach(a => {
    const card = document.createElement('article');
    card.className = 'article-card';
    card.innerHTML = `
      <div class="article-card-body">
        <span class="article-tag">${escapeHtml(a.category)}</span>
        <h3>${escapeHtml(a.title)}</h3>
        <p class="article-meta">By <strong>${escapeHtml(a.authorName)}</strong> · ${escapeHtml(a.authorLocation)} · <time>${formatDate(a.approvedAt)}</time></p>
        ${a.body.split('\n\n').map(p => `<p>${escapeHtml(p)}</p>`).join('')}
        <p class="article-attribution"><em>This story was submitted by a community member and approved for publication by FOS.</em></p>
      </div>
    `;
    grid.appendChild(card);
  });
}

function initArticleSubmitForm() {
  const form = document.getElementById('articleSubmitForm');
  const msg  = document.getElementById('articleFormMessage');
  if (!form) return;

  form.addEventListener('submit', e => {
    e.preventDefault();
    const authorName     = document.getElementById('authorName')?.value.trim();
    const authorLocation = document.getElementById('authorLocation')?.value.trim();
    const title          = document.getElementById('articleTitle')?.value.trim();
    const category       = document.getElementById('articleCategory')?.value;
    const body           = document.getElementById('articleBody')?.value.trim();
    const contact        = document.getElementById('authorContact')?.value.trim();
    const consent        = document.getElementById('consentPublish')?.checked;

    if (!authorName || !authorLocation || !title || !category || !body || !contact) {
      showMsg(msg, 'Please fill in all required fields.', true);
      return;
    }
    if (!consent) {
      showMsg(msg, 'Please tick the consent checkbox before submitting.', true);
      return;
    }

    const submission = {
      id:            Date.now(),
      authorName,
      authorLocation,
      title,
      category,
      body,
      authorContact: contact,
      status:        'pending',
      submittedAt:   new Date().toISOString(),
      approvedAt:    null,
    };

    const articles = getStore(KEYS.articles);
    articles.push(submission);
    setStore(KEYS.articles, articles);

    form.reset();
    showMsg(msg,
      'Thank you! Your story has been submitted and is awaiting review by the FOS team. We'll be in touch.',
      false);
  });
}

/* ------------------------------------
   PROGRAMS PAGE
   Render admin-posted programs + events
   ------------------------------------ */
function initProgramsPage() {
  renderAdminPrograms();
  renderAdminEvents();
}

function renderAdminPrograms() {
  const grid = document.getElementById('programsGrid');
  if (!grid) return;
  const programs = getStore(KEYS.programs);
  programs.forEach(p => {
    const card = document.createElement('article');
    card.className = 'program-card';
    const imgSrc = p.imageUrl || 'image/community impact.jpeg';
    card.innerHTML = `
      <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(p.title)}">
      <div class="program-content">
        <h3>${escapeHtml(p.title)}</h3>
        <p>${escapeHtml(p.description)}</p>
        <p class="program-tag">${escapeHtml(p.category)}</p>
      </div>
    `;
    grid.appendChild(card);
  });
}

function renderAdminEvents() {
  const container = document.getElementById('adminEventsContainer');
  if (!container) return;
  const events = getStore(KEYS.events);
  if (!events.length) return;

  const grid = document.createElement('div');
  grid.className = 'event-grid';
  events.forEach(ev => {
    const card = document.createElement('article');
    card.className = 'event-card';
    const imgSrc = ev.imageUrl || 'image/community event.jpeg';
    card.innerHTML = `
      <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(ev.title)}">
      <div class="event-content">
        <span class="event-badge">${escapeHtml(ev.status)}</span>
        <h3>${escapeHtml(ev.title)}</h3>
        <p><strong>${formatDate(ev.date)}</strong> · ${escapeHtml(ev.location)}</p>
        <p>${escapeHtml(ev.description)}</p>
      </div>
    `;
    grid.appendChild(card);
  });
  container.appendChild(grid);
}

/* ------------------------------------
   ADMIN PAGE
   Login, dashboard tabs, CRUD for
   programs/events, article moderation,
   member list
   ------------------------------------ */
function initAdminPage() {
  const adminLoginSection = document.getElementById('adminLoginSection');
  const adminDashboard    = document.getElementById('adminDashboard');
  const adminNavUser      = document.getElementById('adminNavUser');
  const adminSignOutBtn   = document.getElementById('adminSignOutBtn');

  // Check existing admin session
  const adminSession = getObj(KEYS.adminSess);
  if (adminSession) {
    showAdminDashboard(adminSession);
  }

  // Admin login form
  const loginForm  = document.getElementById('adminLoginForm');
  const loginMsg   = document.getElementById('adminLoginMessage');

  loginForm?.addEventListener('submit', e => {
    e.preventDefault();
    const email    = document.getElementById('adminEmail')?.value.trim().toLowerCase();
    const password = document.getElementById('adminPassword')?.value;

    const admin = ADMIN_CREDENTIALS.find(
      a => a.email.toLowerCase() === email && a.password === password
    );

    if (!admin) {
      showMsg(loginMsg, 'Invalid email or password. Please try again.', true);
      return;
    }

    const sess = { email: admin.email, name: admin.name };
    setObj(KEYS.adminSess, sess);
    showAdminDashboard(sess);
  });

  // Sign out
  adminSignOutBtn?.addEventListener('click', () => {
    clearKey(KEYS.adminSess);
    window.location.reload();
  });

  function showAdminDashboard(sess) {
    adminLoginSection?.classList.add('hidden');
    adminDashboard?.classList.remove('hidden');
    if (adminNavUser)   adminNavUser.textContent = `Signed in as ${sess.name}`;
    if (adminSignOutBtn) adminSignOutBtn.style.display = 'block';

    initAdminTabs();
    renderArticleSubmissions();
    renderAdminProgramsList();
    renderAdminEventsList();
    renderMembersList();
    initPostProgramForm();
    initPostEventForm();
  }
}

/* Admin Tabs */
function initAdminTabs() {
  const tabs   = document.querySelectorAll('.admin-tab');
  const panels = document.querySelectorAll('.admin-panel');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => { t.classList.remove('active'); t.setAttribute('aria-selected','false'); });
      panels.forEach(p => p.classList.add('hidden'));

      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      const target = document.getElementById(tab.dataset.tab);
      if (target) target.classList.remove('hidden');
    });
  });
}

/* Article moderation */
function renderArticleSubmissions() {
  const container  = document.getElementById('articleSubmissionsContainer');
  const badge      = document.getElementById('pendingBadge');
  if (!container) return;

  const articles = getStore(KEYS.articles);
  const pending  = articles.filter(a => a.status === 'pending');

  if (badge) badge.textContent = pending.length || '';

  if (!articles.length) {
    container.innerHTML = '<p style="color:#999;font-style:italic;">No submissions yet.</p>';
    return;
  }

  container.innerHTML = '';
  // Sort: pending first, then by date desc
  const sorted = [...articles].sort((a, b) => {
    if (a.status === 'pending' && b.status !== 'pending') return -1;
    if (a.status !== 'pending' && b.status === 'pending') return 1;
    return new Date(b.submittedAt) - new Date(a.submittedAt);
  });

  sorted.forEach(article => {
    const card = document.createElement('div');
    card.className = `submission-card ${article.status !== 'pending' ? article.status : ''}`;
    card.id = `submission-${article.id}`;

    let actionsHtml = '';
    if (article.status === 'pending') {
      actionsHtml = `
        <div class="submission-actions">
          <button class="btn-approve" data-id="${article.id}">✓ Approve & Publish</button>
          <button class="btn-reject"  data-id="${article.id}">✗ Reject</button>
        </div>`;
    } else {
      const labelClass = article.status === 'approved' ? 'status-approved' : 'status-rejected';
      actionsHtml = `<span class="submission-status-label ${labelClass}">${article.status}</span>`;
    }

    card.innerHTML = `
      <div class="submission-meta">
        Submitted ${formatDate(article.submittedAt)} · ${escapeHtml(article.category)} ·
        Contact: ${escapeHtml(article.authorContact)}
      </div>
      <h4>${escapeHtml(article.title)}</h4>
      <p><strong>By ${escapeHtml(article.authorName)}</strong>, ${escapeHtml(article.authorLocation)}</p>
      <p style="max-height:120px;overflow:hidden;">${escapeHtml(article.body.substring(0, 400))}${article.body.length > 400 ? '…' : ''}</p>
      ${actionsHtml}
    `;
    container.appendChild(card);
  });

  // Approve / reject listeners
  container.querySelectorAll('.btn-approve').forEach(btn => {
    btn.addEventListener('click', () => updateArticleStatus(btn.dataset.id, 'approved'));
  });
  container.querySelectorAll('.btn-reject').forEach(btn => {
    btn.addEventListener('click', () => updateArticleStatus(btn.dataset.id, 'rejected'));
  });
}

function updateArticleStatus(id, status) {
  const articles = getStore(KEYS.articles);
  const idx = articles.findIndex(a => String(a.id) === String(id));
  if (idx === -1) return;
  articles[idx].status = status;
  if (status === 'approved') articles[idx].approvedAt = new Date().toISOString();
  setStore(KEYS.articles, articles);
  renderArticleSubmissions(); // re-render
}

/* Post Program form */
function initPostProgramForm() {
  const form = document.getElementById('postProgramForm');
  const msg  = document.getElementById('postProgramMessage');
  if (!form) return;

  form.addEventListener('submit', e => {
    e.preventDefault();
    const title       = document.getElementById('progTitle')?.value.trim();
    const category    = document.getElementById('progCategory')?.value;
    const description = document.getElementById('progDesc')?.value.trim();
    const imageUrl    = document.getElementById('progImageUrl')?.value.trim();

    if (!title || !category || !description) {
      showMsg(msg, 'Please fill in all required fields.', true);
      return;
    }

    const programs = getStore(KEYS.programs);
    programs.unshift({ id: Date.now(), title, category, description, imageUrl, postedAt: new Date().toISOString() });
    setStore(KEYS.programs, programs);
    form.reset();
    showMsg(msg, 'Program published successfully! It will appear on the Programs page.', false);
    renderAdminProgramsList();
  });
}

function renderAdminProgramsList() {
  const container = document.getElementById('adminProgramsList');
  if (!container) return;
  const programs = getStore(KEYS.programs);
  if (!programs.length) {
    container.innerHTML = '<p style="color:#999;font-style:italic;">No admin-posted programs yet.</p>';
    return;
  }
  container.innerHTML = '';
  programs.forEach(p => {
    const item = document.createElement('div');
    item.className = 'admin-list-item';
    item.innerHTML = `
      <div>
        <h4>${escapeHtml(p.title)}</h4>
        <p>${escapeHtml(p.category)} · Posted ${formatDate(p.postedAt)}</p>
      </div>
      <button class="btn-delete" data-id="${p.id}" data-store="programs">Delete</button>
    `;
    container.appendChild(item);
  });
  bindDeleteButtons(container, KEYS.programs, renderAdminProgramsList);
}

/* Post Event form */
function initPostEventForm() {
  const form = document.getElementById('postEventForm');
  const msg  = document.getElementById('postEventMessage');
  if (!form) return;

  form.addEventListener('submit', e => {
    e.preventDefault();
    const title       = document.getElementById('eventTitle')?.value.trim();
    const date        = document.getElementById('eventDate')?.value;
    const location    = document.getElementById('eventLocation')?.value.trim();
    const status      = document.getElementById('eventStatus')?.value;
    const description = document.getElementById('eventDesc')?.value.trim();
    const imageUrl    = document.getElementById('eventImageUrl')?.value.trim();

    if (!title || !date || !location || !description) {
      showMsg(msg, 'Please fill in all required fields.', true);
      return;
    }

    const events = getStore(KEYS.events);
    events.unshift({ id: Date.now(), title, date, location, status, description, imageUrl, postedAt: new Date().toISOString() });
    setStore(KEYS.events, events);
    form.reset();
    showMsg(msg, 'Event published successfully! It will appear on the Programs & Events page.', false);
    renderAdminEventsList();
    notifyNewsletterSubscribers('event', title);
  });
}

function renderAdminEventsList() {
  const container = document.getElementById('adminEventsList');
  if (!container) return;
  const events = getStore(KEYS.events);
  if (!events.length) {
    container.innerHTML = '<p style="color:#999;font-style:italic;">No admin-posted events yet.</p>';
    return;
  }
  container.innerHTML = '';
  events.forEach(ev => {
    const item = document.createElement('div');
    item.className = 'admin-list-item';
    item.innerHTML = `
      <div>
        <h4>${escapeHtml(ev.title)}</h4>
        <p>${formatDate(ev.date)} · ${escapeHtml(ev.location)} · <span class="submission-status-label status-pending">${escapeHtml(ev.status)}</span></p>
      </div>
      <button class="btn-delete" data-id="${ev.id}">Delete</button>
    `;
    container.appendChild(item);
  });
  bindDeleteButtons(container, KEYS.events, renderAdminEventsList);
}

/* Members list */
function renderMembersList() {
  const container = document.getElementById('membersList');
  if (!container) return;
  const members = getStore(KEYS.members);
  if (!members.length) {
    container.innerHTML = '<p style="color:#999;font-style:italic;">No registered members yet.</p>';
    return;
  }

  const table = document.createElement('table');
  table.className = 'members-table';
  table.innerHTML = `
    <thead>
      <tr>
        <th>#</th>
        <th>Name</th>
        <th>Email</th>
        <th>Phone</th>
        <th>Newsletter</th>
        <th>Registered</th>
      </tr>
    </thead>
    <tbody>
      ${members.map((m, i) => `
        <tr>
          <td>${i + 1}</td>
          <td>${escapeHtml(m.name)}</td>
          <td>${escapeHtml(m.email)}</td>
          <td>${escapeHtml(m.phone)}</td>
          <td>${m.newsletter
            ? '<span class="newsletter-yes">✓ Yes</span>'
            : '<span class="newsletter-no">No</span>'}</td>
          <td>${formatDate(m.registeredAt)}</td>
        </tr>
      `).join('')}
    </tbody>
  `;
  container.innerHTML = '';
  container.appendChild(table);
  container.insertAdjacentHTML('afterbegin',
    `<p style="font-size:13px;color:#716d64;margin-bottom:16px;">
      ${members.length} registered member${members.length !== 1 ? 's' : ''} ·
      ${members.filter(m => m.newsletter).length} newsletter subscriber${members.filter(m => m.newsletter).length !== 1 ? 's' : ''}
    </p>`
  );
}

/* Delete helper */
function bindDeleteButtons(container, storeKey, reRender) {
  container.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!confirm('Delete this item? This cannot be undone.')) return;
      const items = getStore(storeKey).filter(i => String(i.id) !== String(btn.dataset.id));
      setStore(storeKey, items);
      reRender();
    });
  });
}

/* Newsletter notification (console log — replace with real email API) */
function notifyNewsletterSubscribers(type, title) {
  const subscribers = getStore(KEYS.members).filter(m => m.newsletter);
  if (!subscribers.length) return;
  // In a real app, this would call a backend endpoint or email service.
  // For now, we log to console as a placeholder.
  console.info(
    `[FOS] Newsletter notification: New ${type} "${title}" — ` +
    `${subscribers.length} subscriber(s) would be notified: ` +
    subscribers.map(s => s.email).join(', ')
  );
}

/* ------------------------------------
   EMAIL VALIDATION HELPER
   ------------------------------------ */
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
