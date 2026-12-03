// Brews & Blessings - shared navigation bar + session helpers.
// Used by Dashboard.html AND pos.html (and any other page you add later),
// so every page has the same sidebar, login check and auto-logout.
//
// To connect a new page: put its file name in PAGES below. That's the only edit needed.

(function () {
  'use strict';

  const LOGIN_URL = '../Login Page/Login.html';
  const IDLE_MS = 10 * 60 * 1000; // auto-logout after 10 minutes of inactivity

  // ---------- Page file names (edit these) ----------
  const PAGES = {
    dash: '../Dashboard/Dashboard.html',
    orders: '../POS/pos.html',
    inv: '../Inventory/Inventory.html',    
    tx: '../Transactions/Transactions.html',
    exp: '../Expense/Expense.html',
    settings: '../Settings/Settings.html'
};

  const NAV = {
    Owner: [
      ['dash', 'Dashboard'],
      ['orders', 'Order/POS'],
      ['inv', 'Inventory'],
      ['tx', 'Transactions'],
      ['exp', 'Expense and Costing']
    ],
    Barista: [
      ['orders', 'Order/POS'],
      ['inv', 'Inventory']
    ],
    Admin: [
      ['settings', 'System Maintenance']
    ]
  };

  const ICON = {
    dash: '<path d="M3 11l9-8 9 8v10H3z"/>',
    orders: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/>',
    inv: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 10h8M8 14h8"/>',
    tx: '<path d="M4 9h16l-4-4M20 15H4l4 4"/>',
    exp: '<path d="M4 4h8l8 8-8 8-8-8z"/><circle cx="8.5" cy="8.5" r="1"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
    out: '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>'
  };


  const ico = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

  // ---------- Styles (injected once, scoped to .side so they never clash with a page's own CSS) ----------
  const CSS = `
.side{position:sticky;top:0;align-self:flex-start;height:100vh;height:100dvh;overflow-y:auto;width:200px;flex-shrink:0;background:#1f5459;color:#f3ede2;padding:16px 12px;display:flex;flex-direction:column;gap:4px;font:14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;box-sizing:border-box}
.side *{box-sizing:border-box}
.side .brandbox{display:flex;flex-direction:column;align-items:flex-start;gap:8px;font:700 14px/1.3 Georgia,serif;padding:2px 4px 16px}
.side .brandbox img{width:64px;height:64px;border-radius:50%;background:#fbf8f1;object-fit:cover;flex-shrink:0}
.side nav,.side .foot{display:flex;flex-direction:column;gap:4px}
.side nav{flex:1}
.side a,.side button{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;text-align:left;border:0;background:none;color:inherit;padding:10px 12px;margin:0;border-radius:10px;cursor:pointer;transition:background .2s,color .2s;font:inherit;font-size:13px;text-decoration:none}
.side a:hover,.side button:hover{background:rgba(255,255,255,.12)}
.side a.on{background:#f2ecdf;color:#1f5459;font-weight:600}
.side a:focus-visible,.side button:focus-visible{outline:3px solid #f3ede2;outline-offset:1px}
.side a.on:focus-visible{outline-color:#2f7d7d}
.side .ic{width:18px;height:18px;flex-shrink:0;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.side .sh{display:none}

/* Tablet (iPad portrait and landscape): icon-only sidebar, names show as tooltips */
@media(max-width:1100px) and (min-width:601px){
.side{width:72px;padding:14px 8px;align-items:center}
.side .brandbox{align-items:center;padding:0 0 14px}
.side .brandbox img{width:44px;height:44px}
.side .brandbox span,.side .lbl{display:none}
.side nav,.side .foot{align-items:center}
.side a,.side button{width:48px;height:48px;min-height:48px;justify-content:center;padding:0}
.side .ic{width:22px;height:22px}
}

/* Phone: bottom tab bar */
@media(max-width:600px){
.side{position:fixed;top:auto;left:0;right:0;bottom:0;width:100%;height:auto;overflow:visible;flex-direction:row;align-items:center;gap:0;padding:6px 6px calc(6px + env(safe-area-inset-bottom,0px));z-index:40;box-shadow:0 -4px 16px rgba(42,29,21,.18)}
.side .brandbox,.side .lbl{display:none}
.side .sh{display:block;max-width:100%;white-space:normal;overflow-wrap:anywhere;hyphens:auto}
.side nav{flex:1 1 auto;flex-direction:row;justify-content:space-around;gap:2px;min-width:0}
.side .foot{flex:0 0 16.667%;min-width:0;flex-direction:row;gap:2px}
.side nav a,.side .foot button{flex:1 1 0;min-width:0;max-width:none;flex-direction:column;justify-content:center;gap:3px;min-height:56px;padding:5px 2px;border-radius:12px;font-size:9px;line-height:1.15;text-align:center}
.side .foot button{flex:1 1 0;min-width:0}
.side .ic{width:19px;height:19px;flex-shrink:0}
.side .ic{width:20px;height:20px}
body:has(>.side){padding-bottom:calc(68px + env(safe-area-inset-bottom,0px))}
}
@media(prefers-reduced-motion:reduce){.side a,.side button{transition:none}}
`;

  function injectCSS() {
    if (document.getElementById('bb-nav-css')) return;
    const s = document.createElement('style');
    s.id = 'bb-nav-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  // ---------- Session ----------
  function getSessionUser() {
    try {
      return JSON.parse(sessionStorage.getItem('me') || 'null');
    } catch (error) {
      console.error('Session loading error:', error);
      sessionStorage.removeItem('me');
      return null;
    }
  }

  // Returns the logged-in user, or sends the visitor to the login page and returns null.
  function requireLogin() {
    const me = getSessionUser();
    if (!me || !NAV[me.role]) {
      sessionStorage.removeItem('me');
      location.replace(LOGIN_URL);
      return null;
    }
    return me;
  }

  const canSee = (role, key) => !!NAV[role] && NAV[role].some((n) => n[0] === key);

  // The first page in a role's menu (where that role lands after login).
  function homeFor(role) {
    const first = NAV[role] && NAV[role][0][0];
    return (first && PAGES[first]) || PAGES.orders;
  }

  async function logout(notice) {
    try {
      const response = await BBAPI.fetch(`${BBAPI.base}/logout`, { method: 'POST' });
      if (!response.ok) {
        throw new Error(`Logout failed with server error (${response.status}).`);
      }
    } catch (error) {
      console.error('Could not revoke the server session:', error);
      notice = notice || 'The server could not end your session; it will expire automatically.';
    } finally {
      sessionStorage.removeItem('me');
      if (notice) sessionStorage.notice = notice;
      location.replace(LOGIN_URL);
    }
  }

  // ---------- Auto-logout after inactivity ----------
  let idleTimer;
  let idleStarted = false;

  function resetIdle() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      logout('You were logged out after 10 minutes of inactivity.');
    }, IDLE_MS);
  }

  function startIdle() {
    resetIdle();
    if (idleStarted) return;
    idleStarted = true;
    ['click', 'keydown'].forEach((ev) => document.addEventListener(ev, resetIdle));
  }

  // ---------- Sidebar ----------
  // active = the key of the current page ('dash', 'orders', ...)
  function sidebar(active) {
    const me = getSessionUser();
    const nav = (me && NAV[me.role]) || [];
    const logo = window.LOGO || '../Img/B&B Logo.jpg';

    const item = (n) => {
      const href = PAGES[n[0]];
      const on = n[0] === active;
      return `<a href="${esc(href)}" class="${on ? 'on' : ''}" title="${esc(n[1])}" aria-label="${esc(n[1])}"${on ? ' aria-current="page"' : ''}>${ico(n[0])}<span class="lbl">${esc(n[1])}</span><span class="sh" aria-hidden="true">${esc(n[1])}</span></a>`;
    };

    return `<aside class="side">
      <div class="brandbox">
        <img src="${esc(logo)}" alt="Cafe logo">
        <span>Brews &amp; Blessings</span>
      </div>
      <nav aria-label="Main">
        ${nav.map(item).join('')}
      </nav>
      <div class="foot">
        <button type="button" data-nav-out title="Log out" aria-label="Log out">${ico('out')}<span class="lbl">Log out</span><span class="sh" aria-hidden="true">Log out</span></button>
      </div>
    </aside>`;
  }

  // For pages that have no JS-built layout (like pos.html): checks login, adds the sidebar
  // as the first thing in <body>, and starts the inactivity timer.
  function mount(active) {
    const me = requireLogin();
    if (!me) return null;
    if (!canSee(me.role, active)) {
      location.replace(homeFor(me.role));
      return null;
    }
    document.body.insertAdjacentHTML('afterbegin', sidebar(active));
    startIdle();
    return me;
  }

  
  // ---------- Sidebar navigation ----------
  document.addEventListener('click', (e) => {

    // Logout button
    const out = e.target.closest('[data-nav-out]');

    if (out) {
      e.preventDefault();
      logout();
      return;
    }

    // Sidebar page links
    const link = e.target.closest('.side a');

    if (!link) return;

    // Allow opening links in another tab
    if (
      e.button !== 0 ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.metaKey ||
      link.target === '_blank'
    ) {
      return;
    }

    const destination = new URL(link.href, location.href);

    // Ignore external links and current page
    if (
      destination.origin !== location.origin ||
      destination.href === location.href
    ) {
      return;
    }

    // Navigate immediately
    e.preventDefault();
    window.location.href = destination.href;

  });


  injectCSS();

  window.BBNav = { requireLogin, getSessionUser, canSee, homeFor, sidebar, mount, startIdle, logout, LOGIN_URL };
})();
