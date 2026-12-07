/* =============================================
   FRIENDS OF SOCIETY — Main Script
   Backend: Supabase (PostgreSQL + Auth)
   All data is stored in Supabase — no localStorage
   is used for persistent data. Only the admin
   session token is kept in sessionStorage for the
   duration of the browser tab.
   ============================================= */

/* ------------------------------------
   SUPABASE CLIENT
   ------------------------------------ */
const SUPABASE_URL    = 'https://zxfgtrdsgnxmrsfhvzps.supabase.co';
const SUPABASE_ANON   = 'sb_publishable_fsUx4SLfH0F8oWw3UGwuog_KNCa_C0L';
const STORAGE_BUCKET  = 'fos-images';
const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_ANON);

/**
 * Returns the public Supabase Storage URL for an image filename.
 * Filenames with spaces are stored with hyphens (matching the upload tool).
 * Falls back to a local path if the filename looks like a full URL already.
 *
 * Usage:
 *   imgUrl('youth forum.jpeg')
 *   → https://zxfgtrdsgnxmrsfhvzps.supabase.co/storage/v1/object/public/fos-images/youth-forum.jpeg
 */
function imgUrl(filename) {
  if (!filename) return '';
  // Already a full URL (http/https) — return as-is
  if (/^https?:\/\//i.test(filename)) return filename;
  // Strip any leading "image/" path prefix, sanitise spaces → hyphens
  const name = filename.replace(/^image\//i, '').replace(/\s+/g, '-');
  return `${SUPABASE_URL}/storage/v1/object/public/${STORAGE_BUCKET}/${name}`;
}

/* ------------------------------------
   HELPERS
   ------------------------------------ */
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

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function setLoading(btn, loading) {
  if (!btn) return;
  btn.disabled = loading;
  btn.style.opacity = loading ? '0.65' : '1';
}

/* Admin session lives only for this browser tab */
const AdminSession = {
  set(data)  { sessionStorage.setItem('fos_admin', JSON.stringify(data)); },
  get()      { try { return JSON.parse(sessionStorage.getItem('fos_admin')); } catch { return null; } },
  clear()    { sessionStorage.removeItem('fos_admin'); },
};

/* ------------------------------------
   DOM READY
   ------------------------------------ */
document.addEventListener('DOMContentLoaded', async () => {

  // Copyright year
  const yearSpan = document.getElementById('year');
  if (yearSpan) yearSpan.textContent = new Date().getFullYear();

  // Mobile nav toggle
  initNavToggle();

  // Page-specific logic
  const page = window.location.pathname.split('/').pop() || 'index.html';

  if (page === 'contact.html' || page === '' || page === 'index.html') {
    initContactForm();
  }
  if (page === 'get-involved.html') {
    await initGetInvolved();
  }
  if (page === 'impact.html') {
    await initImpactPage();
  }
  if (page === 'programs.html') {
    await initProgramsPage();
  }
  if (page === 'admin.html') {
    await initAdminPage();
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
   CONTACT FORM
   Saves enquiry to Supabase + opens mailto
   ------------------------------------ */
function initContactForm() {
  const form = document.getElementById('contactForm');
  const msg  = document.getElementById('formMessage');
  if (!form) return;

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const name     = document.getElementById('name')?.value.trim();
    const email    = document.getElementById('email')?.value.trim();
    const interest = document.getElementById('interest')?.value;
    const message  = document.getElementById('message')?.value.trim();

    if (!name || !email || !interest || !message) {
      showMsg(msg, 'Please complete all required fields.', true);
      return;
    }

    // Save to Supabase enquiries table
    const { error } = await db.from('enquiries').insert({ name, email, interest, message });
    if (error) {
      console.warn('Enquiry save error:', error.message);
      // Non-fatal — still open mailto
    }

    // Open email client as fallback
    const recipient = 'friendsofsociety8@gmail.com';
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
   Uses Supabase Auth for community members.
   Registration: signUp with email + password,
   then inserts a row in public.members.
   Login: signInWithPassword.
   ------------------------------------ */
async function initGetInvolved() {
  const tabRegister   = document.getElementById('tab-register');
  const tabLogin      = document.getElementById('tab-login');
  const panelRegister = document.getElementById('panel-register');
  const panelLogin    = document.getElementById('panel-login');
  const panelWelcome  = document.getElementById('panel-welcome');

  // Check for existing Supabase Auth session
  const { data: { session } } = await db.auth.getSession();
  if (session?.user) {
    const { data: member } = await db
      .from('members')
      .select('*')
      .eq('auth_id', session.user.id)
      .single();
    if (member) { showWelcomePanel(member); return; }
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

  /* ---- REGISTER ---- */
  const registerForm = document.getElementById('registerForm');
  const regMsg       = document.getElementById('registerMessage');
  const regBtn       = registerForm?.querySelector('button[type="submit"]');

  registerForm?.addEventListener('submit', async e => {
    e.preventDefault();
    const name       = document.getElementById('regName')?.value.trim();
    const email      = document.getElementById('regEmail')?.value.trim().toLowerCase();
    const phone      = document.getElementById('regPhone')?.value.trim();
    const password   = document.getElementById('regPassword')?.value;
    const newsletter = document.getElementById('regNewsletter')?.checked || false;

    if (!name || !email || !phone || !password) {
      showMsg(regMsg, 'Please fill in all required fields.', true);
      return;
    }
    if (!isValidEmail(email)) {
      showMsg(regMsg, 'Please enter a valid email address.', true);
      return;
    }
    if (password.length < 6) {
      showMsg(regMsg, 'Password must be at least 6 characters.', true);
      return;
    }

    setLoading(regBtn, true);
    showMsg(regMsg, 'Creating your account…', false);

    // Create Supabase Auth user
    const { data: authData, error: authError } = await db.auth.signUp({ email, password });
    if (authError) {
      showMsg(regMsg, authError.message, true);
      setLoading(regBtn, false);
      return;
    }

    // Insert member profile
    const { data: member, error: profileError } = await db
      .from('members')
      .insert({ auth_id: authData.user.id, name, email, phone, newsletter })
      .select()
      .single();

    if (profileError) {
      showMsg(regMsg, 'Account created but profile save failed. Please contact FOS.', true);
      setLoading(regBtn, false);
      return;
    }

    setLoading(regBtn, false);
    showWelcomePanel(member);
  });

  /* ---- LOGIN ---- */
  const loginForm = document.getElementById('loginForm');
  const loginMsg  = document.getElementById('loginMessage');
  const loginBtn  = loginForm?.querySelector('button[type="submit"]');

  loginForm?.addEventListener('submit', async e => {
    e.preventDefault();
    const email    = document.getElementById('loginEmail')?.value.trim().toLowerCase();
    const password = document.getElementById('loginPassword')?.value;

    if (!email || !password) {
      showMsg(loginMsg, 'Please enter your email and password.', true);
      return;
    }

    setLoading(loginBtn, true);
    showMsg(loginMsg, 'Signing in…', false);

    const { data: authData, error: authError } = await db.auth.signInWithPassword({ email, password });
    if (authError) {
      showMsg(loginMsg, 'Incorrect email or password.', true);
      setLoading(loginBtn, false);
      return;
    }

    const { data: member, error: profileError } = await db
      .from('members')
      .select('*')
      .eq('auth_id', authData.user.id)
      .single();

    setLoading(loginBtn, false);

    if (profileError || !member) {
      showMsg(loginMsg, 'Account found but profile missing. Please contact FOS.', true);
      return;
    }

    showWelcomePanel(member);
  });

  /* ---- WELCOME PANEL ---- */
  function showWelcomePanel(member) {
    [panelRegister, panelLogin, tabRegister, tabLogin].forEach(el => el?.classList.add('hidden'));
    panelWelcome?.classList.remove('hidden');

    const welcomeName = document.getElementById('welcomeName');
    if (welcomeName) welcomeName.textContent = member.name;

    const note = document.getElementById('welcomeNewsletterNote');
    if (note) {
      note.textContent = member.newsletter
        ? '✓ You are subscribed to the FOS newsletter and will receive updates about new programs and events.'
        : 'You are not subscribed to the newsletter. Contact us if you\'d like to subscribe.';
    }
  }

  /* ---- SIGN OUT ---- */
  document.getElementById('signOutBtn')?.addEventListener('click', async () => {
    await db.auth.signOut();
    window.location.reload();
  });
}

/* ------------------------------------
   IMPACT PAGE — Published articles
   ------------------------------------ */
async function initImpactPage() {
  await renderPublishedArticles();
  initArticleSubmitForm();
}

async function renderPublishedArticles() {
  const grid  = document.getElementById('articlesGrid');
  const noMsg = document.getElementById('noArticlesMsg');
  if (!grid) return;

  const { data: articles, error } = await db
    .from('articles')
    .select('*')
    .eq('status', 'approved')
    .order('approved_at', { ascending: false });

  if (error) {
    console.error('Articles load error:', error.message);
    if (noMsg) noMsg.style.display = 'block';
    return;
  }

  if (!articles || !articles.length) {
    if (noMsg) noMsg.style.display = 'block';
    return;
  }

  if (noMsg) noMsg.style.display = 'none';

  articles.forEach(a => {
    const card = document.createElement('article');
    card.className = 'article-card';
    card.innerHTML = `
      <div class="article-card-body">
        <span class="article-tag">${escapeHtml(a.category)}</span>
        <h3>${escapeHtml(a.title)}</h3>
        <p class="article-meta">
          By <strong>${escapeHtml(a.author_name)}</strong> ·
          ${escapeHtml(a.author_location)} ·
          <time>${formatDate(a.approved_at)}</time>
        </p>
        ${a.body.split('\n\n').map(p => `<p>${escapeHtml(p)}</p>`).join('')}
        <p class="article-attribution">
          <em>This story was submitted by a community member and approved for publication by FOS.</em>
        </p>
      </div>
    `;
    grid.appendChild(card);
  });
}

function initArticleSubmitForm() {
  const form = document.getElementById('articleSubmitForm');
  const msg  = document.getElementById('articleFormMessage');
  const btn  = form?.querySelector('button[type="submit"]');
  if (!form) return;

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const author_name     = document.getElementById('authorName')?.value.trim();
    const author_location = document.getElementById('authorLocation')?.value.trim();
    const title           = document.getElementById('articleTitle')?.value.trim();
    const category        = document.getElementById('articleCategory')?.value;
    const body            = document.getElementById('articleBody')?.value.trim();
    const author_contact  = document.getElementById('authorContact')?.value.trim();
    const consent         = document.getElementById('consentPublish')?.checked;

    if (!author_name || !author_location || !title || !category || !body || !author_contact) {
      showMsg(msg, 'Please fill in all required fields.', true);
      return;
    }
    if (!consent) {
      showMsg(msg, 'Please tick the consent checkbox before submitting.', true);
      return;
    }

    setLoading(btn, true);
    showMsg(msg, 'Submitting your story…', false);

    const { error } = await db.from('articles').insert({
      author_name, author_location, title, category, body, author_contact,
      status: 'pending',
    });

    setLoading(btn, false);

    if (error) {
      showMsg(msg, 'Submission failed. Please try again or contact FOS directly.', true);
      return;
    }

    form.reset();
    showMsg(msg,
      'Thank you! Your story has been submitted and is awaiting review by the FOS team. We\'ll be in touch.',
      false);
  });
}

/* ------------------------------------
   PROGRAMS PAGE — Load from Supabase
   ------------------------------------ */
async function initProgramsPage() {
  await renderAdminPrograms();
  await renderAdminEvents();
}

async function renderAdminPrograms() {
  const grid = document.getElementById('programsGrid');
  if (!grid) return;

  const { data: programs, error } = await db
    .from('programs')
    .select('*')
    .order('posted_at', { ascending: false });

  if (error || !programs?.length) return;

  programs.forEach(p => {
    const card = document.createElement('article');
    card.className = 'program-card';
    const src = imgUrl(p.image_url || 'community-impact.jpeg');
    card.innerHTML = `
      <img src="${escapeHtml(src)}" alt="${escapeHtml(p.title)}">
      <div class="program-content">
        <h3>${escapeHtml(p.title)}</h3>
        <p>${escapeHtml(p.description)}</p>
        <p class="program-tag">${escapeHtml(p.category)}</p>
      </div>
    `;
    grid.appendChild(card);
  });
}

async function renderAdminEvents() {
  const container = document.getElementById('adminEventsContainer');
  if (!container) return;

  const { data: events, error } = await db
    .from('events')
    .select('*')
    .order('event_date', { ascending: true });

  if (error || !events?.length) return;

  const grid = document.createElement('div');
  grid.className = 'event-grid';

  events.forEach(ev => {
    const card = document.createElement('article');
    card.className = 'event-card';
    const src = imgUrl(ev.image_url || 'community-event.jpeg');
    card.innerHTML = `
      <img src="${escapeHtml(src)}" alt="${escapeHtml(ev.title)}">
      <div class="event-content">
        <span class="event-badge">${escapeHtml(ev.status)}</span>
        <h3>${escapeHtml(ev.title)}</h3>
        <p><strong>${formatDate(ev.event_date)}</strong> · ${escapeHtml(ev.location)}</p>
        <p>${escapeHtml(ev.description)}</p>
      </div>
    `;
    grid.appendChild(card);
  });
  container.appendChild(grid);
}

/* ------------------------------------
   ADMIN PAGE
   ------------------------------------ */
async function initAdminPage() {
  const loginSection  = document.getElementById('adminLoginSection');
  const dashboard     = document.getElementById('adminDashboard');
  const adminNavUser  = document.getElementById('adminNavUser');
  const adminSignOut  = document.getElementById('adminSignOutBtn');

  // Restore admin session from sessionStorage
  const saved = AdminSession.get();
  if (saved) {
    revealDashboard(saved);
  }

  /* ---- ADMIN LOGIN ---- */
  const loginForm = document.getElementById('adminLoginForm');
  const loginMsg  = document.getElementById('adminLoginMessage');
  const loginBtn  = loginForm?.querySelector('button[type="submit"]');

  loginForm?.addEventListener('submit', async e => {
    e.preventDefault();
    const email    = document.getElementById('adminEmail')?.value.trim().toLowerCase();
    const password = document.getElementById('adminPassword')?.value;

    if (!email || !password) {
      showMsg(loginMsg, 'Please enter your email and password.', true);
      return;
    }

    setLoading(loginBtn, true);
    showMsg(loginMsg, 'Verifying credentials…', false);

    // Call the SECURITY DEFINER RPC — password never touches the client
    const { data, error } = await db.rpc('verify_admin', {
      p_email: email,
      p_password: password,
    });

    setLoading(loginBtn, false);

    if (error || !data || data.length === 0) {
      showMsg(loginMsg, 'Invalid email or password.', true);
      return;
    }

    const admin = { id: data[0].id, name: data[0].name, email: data[0].email };
    AdminSession.set(admin);
    revealDashboard(admin);
  });

  /* ---- SIGN OUT ---- */
  adminSignOut?.addEventListener('click', () => {
    AdminSession.clear();
    window.location.reload();
  });

  /* ---- REVEAL DASHBOARD ---- */
  async function revealDashboard(admin) {
    loginSection?.classList.add('hidden');
    dashboard?.classList.remove('hidden');
    if (adminNavUser)  adminNavUser.textContent  = `Signed in as ${admin.name}`;
    if (adminSignOut)  adminSignOut.style.display = 'block';

    initAdminTabs();
    await renderArticleSubmissions();
    await renderAdminProgramsAdmin();
    await renderAdminEventsAdmin();
    await renderMembersList();
    await renderEnquiriesList();
    initPostProgramForm(admin);
    initPostEventForm(admin);
    initChangePassword();
  }
}

/* ---- ADMIN TABS ---- */
function initAdminTabs() {
  const tabs   = document.querySelectorAll('.admin-tab');
  const panels = document.querySelectorAll('.admin-panel');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t  => { t.classList.remove('active'); t.setAttribute('aria-selected', 'false'); });
      panels.forEach(p => p.classList.add('hidden'));
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      document.getElementById(tab.dataset.tab)?.classList.remove('hidden');
    });
  });
}

/* ---- ARTICLE MODERATION ---- */
async function renderArticleSubmissions() {
  const container = document.getElementById('articleSubmissionsContainer');
  const badge     = document.getElementById('pendingBadge');
  if (!container) return;

  const { data: articles, error } = await db.rpc('admin_get_articles');
  if (error) {
    container.innerHTML = `<p style="color:#c0392b;">Error loading submissions: ${error.message}</p>`;
    return;
  }

  const pending = (articles || []).filter(a => a.status === 'pending');
  if (badge) badge.textContent = pending.length || '';

  if (!articles?.length) {
    container.innerHTML = '<p style="color:#999;font-style:italic;">No submissions yet.</p>';
    return;
  }

  container.innerHTML = '';
  const sorted = [...articles].sort((a, b) => {
    if (a.status === 'pending' && b.status !== 'pending') return -1;
    if (a.status !== 'pending' && b.status === 'pending') return 1;
    return new Date(b.submitted_at) - new Date(a.submitted_at);
  });

  sorted.forEach(article => {
    const card = document.createElement('div');
    card.className = `submission-card ${article.status !== 'pending' ? article.status : ''}`;

    let actionsHtml = '';
    if (article.status === 'pending') {
      actionsHtml = `
        <div class="submission-actions">
          <button class="btn-approve" data-id="${article.id}">✓ Approve & Publish</button>
          <button class="btn-reject"  data-id="${article.id}">✗ Reject</button>
        </div>`;
    } else {
      const cls = article.status === 'approved' ? 'status-approved' : 'status-rejected';
      actionsHtml = `<span class="submission-status-label ${cls}">${article.status}</span>`;
    }

    card.innerHTML = `
      <div class="submission-meta">
        Submitted ${formatDate(article.submitted_at)} · ${escapeHtml(article.category)} ·
        Contact: ${escapeHtml(article.author_contact)}
      </div>
      <h4>${escapeHtml(article.title)}</h4>
      <p><strong>By ${escapeHtml(article.author_name)}</strong>, ${escapeHtml(article.author_location)}</p>
      <p style="max-height:120px;overflow:hidden;">
        ${escapeHtml(article.body.substring(0, 400))}${article.body.length > 400 ? '…' : ''}
      </p>
      ${actionsHtml}
    `;
    container.appendChild(card);
  });

  container.querySelectorAll('.btn-approve').forEach(btn =>
    btn.addEventListener('click', () => updateArticleStatus(btn.dataset.id, 'approved')));
  container.querySelectorAll('.btn-reject').forEach(btn =>
    btn.addEventListener('click', () => updateArticleStatus(btn.dataset.id, 'rejected')));
}

async function updateArticleStatus(id, status) {
  const { error } = await db.rpc('admin_update_article_status', {
    p_id: Number(id),
    p_status: status,
  });
  if (error) { alert('Update failed: ' + error.message); return; }
  await renderArticleSubmissions();
}

/* ---- POST PROGRAM ---- */
function initPostProgramForm() {
  const form = document.getElementById('postProgramForm');
  const msg  = document.getElementById('postProgramMessage');
  const btn  = form?.querySelector('button[type="submit"]');
  if (!form) return;

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const title       = document.getElementById('progTitle')?.value.trim();
    const category    = document.getElementById('progCategory')?.value;
    const description = document.getElementById('progDesc')?.value.trim();
    const image_url   = document.getElementById('progImageUrl')?.value.trim();

    if (!title || !category || !description) {
      showMsg(msg, 'Please fill in all required fields.', true);
      return;
    }

    setLoading(btn, true);
    const { error } = await db.rpc('admin_insert_program', {
      p_title: title, p_category: category,
      p_description: description, p_image_url: image_url || '',
    });
    setLoading(btn, false);

    if (error) { showMsg(msg, 'Error: ' + error.message, true); return; }
    form.reset();
    showMsg(msg, 'Program published! It will appear on the Programs page.', false);
    await renderAdminProgramsAdmin();
  });
}

async function renderAdminProgramsAdmin() {
  const container = document.getElementById('adminProgramsList');
  if (!container) return;

  const { data: programs, error } = await db
    .from('programs').select('*').order('posted_at', { ascending: false });

  if (error) { container.innerHTML = `<p style="color:#c0392b;">${error.message}</p>`; return; }
  if (!programs?.length) {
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
        <p>${escapeHtml(p.category)} · Posted ${formatDate(p.posted_at)}</p>
        ${p.image_url ? `<p style="font-size:12px;color:#9a9488;margin-top:3px;">Image: ${escapeHtml(p.image_url)}</p>` : ''}
      </div>
      <button class="btn-delete" data-id="${p.id}">Delete</button>
    `;
    container.appendChild(item);
  });

  container.querySelectorAll('.btn-delete').forEach(btn =>
    btn.addEventListener('click', async () => {
      if (!confirm('Delete this program? This cannot be undone.')) return;
      await db.rpc('admin_delete_program', { p_id: Number(btn.dataset.id) });
      await renderAdminProgramsAdmin();
    }));
}

/* ---- POST EVENT ---- */
function initPostEventForm() {
  const form = document.getElementById('postEventForm');
  const msg  = document.getElementById('postEventMessage');
  const btn  = form?.querySelector('button[type="submit"]');
  if (!form) return;

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const title       = document.getElementById('eventTitle')?.value.trim();
    const event_date  = document.getElementById('eventDate')?.value;
    const location    = document.getElementById('eventLocation')?.value.trim();
    const status      = document.getElementById('eventStatus')?.value;
    const description = document.getElementById('eventDesc')?.value.trim();
    const image_url   = document.getElementById('eventImageUrl')?.value.trim();

    if (!title || !event_date || !location || !description) {
      showMsg(msg, 'Please fill in all required fields.', true);
      return;
    }

    setLoading(btn, true);
    const { error } = await db.rpc('admin_insert_event', {
      p_title: title, p_event_date: event_date, p_location: location,
      p_status: status, p_description: description, p_image_url: image_url || '',
    });
    setLoading(btn, false);

    if (error) { showMsg(msg, 'Error: ' + error.message, true); return; }
    form.reset();
    showMsg(msg, 'Event published! It will appear on the Programs & Events page.', false);
    await renderAdminEventsAdmin();
  });
}

async function renderAdminEventsAdmin() {
  const container = document.getElementById('adminEventsList');
  if (!container) return;

  const { data: events, error } = await db
    .from('events').select('*').order('event_date', { ascending: true });

  if (error) { container.innerHTML = `<p style="color:#c0392b;">${error.message}</p>`; return; }
  if (!events?.length) {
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
        <p>
          ${formatDate(ev.event_date)} · ${escapeHtml(ev.location)} ·
          <span class="submission-status-label status-pending">${escapeHtml(ev.status)}</span>
        </p>
      </div>
      <button class="btn-delete" data-id="${ev.id}">Delete</button>
    `;
    container.appendChild(item);
  });

  container.querySelectorAll('.btn-delete').forEach(btn =>
    btn.addEventListener('click', async () => {
      if (!confirm('Delete this event? This cannot be undone.')) return;
      await db.rpc('admin_delete_event', { p_id: Number(btn.dataset.id) });
      await renderAdminEventsAdmin();
    }));
}

/* ---- MEMBERS LIST ---- */
async function renderMembersList() {
  const container = document.getElementById('membersList');
  if (!container) return;

  const { data: members, error } = await db.rpc('admin_get_members');
  if (error) { container.innerHTML = `<p style="color:#c0392b;">${error.message}</p>`; return; }
  if (!members?.length) {
    container.innerHTML = '<p style="color:#999;font-style:italic;">No registered members yet.</p>';
    return;
  }

  const subCount = members.filter(m => m.newsletter).length;
  container.innerHTML = `
    <p style="font-size:13px;color:#716d64;margin-bottom:16px;">
      ${members.length} registered member${members.length !== 1 ? 's' : ''} ·
      ${subCount} newsletter subscriber${subCount !== 1 ? 's' : ''}
    </p>
    <table class="members-table">
      <thead>
        <tr>
          <th>#</th><th>Name</th><th>Email</th><th>Phone</th><th>Newsletter</th><th>Registered</th>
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
            <td>${formatDate(m.created_at)}</td>
          </tr>`).join('')}
      </tbody>
    </table>`;
}

/* ---- ENQUIRIES LIST ---- */
async function renderEnquiriesList() {
  const container = document.getElementById('adminEnquiriesList');
  if (!container) return;

  const { data: enquiries, error } = await db.rpc('admin_get_enquiries');
  if (error) { container.innerHTML = `<p style="color:#c0392b;">${error.message}</p>`; return; }
  if (!enquiries?.length) {
    container.innerHTML = '<p style="color:#999;font-style:italic;">No contact enquiries yet.</p>';
    return;
  }

  container.innerHTML = '';
  enquiries.forEach(q => {
    const card = document.createElement('div');
    card.className = 'submission-card';
    card.innerHTML = `
      <div class="submission-meta">${formatDate(q.submitted_at)} · ${escapeHtml(q.interest)}</div>
      <h4>${escapeHtml(q.name)} — <a href="mailto:${escapeHtml(q.email)}">${escapeHtml(q.email)}</a></h4>
      <p>${escapeHtml(q.message)}</p>
    `;
    container.appendChild(card);
  });
}

/* ---- CHANGE ADMIN PASSWORD ---- */
function initChangePassword() {
  const form = document.getElementById('changePasswordForm');
  const msg  = document.getElementById('changePasswordMessage');
  const btn  = form?.querySelector('button[type="submit"]');
  if (!form) return;

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const admin      = AdminSession.get();
    const oldPwd     = document.getElementById('oldPassword')?.value;
    const newPwd     = document.getElementById('newPassword')?.value;
    const confirmPwd = document.getElementById('confirmPassword')?.value;

    if (!oldPwd || !newPwd || !confirmPwd) {
      showMsg(msg, 'Please fill in all fields.', true); return;
    }
    if (newPwd !== confirmPwd) {
      showMsg(msg, 'New passwords do not match.', true); return;
    }
    if (newPwd.length < 8) {
      showMsg(msg, 'New password must be at least 8 characters.', true); return;
    }

    setLoading(btn, true);
    const { data, error } = await db.rpc('change_admin_password', {
      p_email: admin.email, p_old_password: oldPwd, p_new_password: newPwd,
    });
    setLoading(btn, false);

    if (error || !data) {
      showMsg(msg, error?.message || 'Incorrect current password.', true); return;
    }
    form.reset();
    showMsg(msg, 'Password changed successfully.', false);
  });
}
