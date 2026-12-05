// Brews & Blessings - shared navigation bar + session helpers.
// Used by Dashboard.html AND pos.html (and any other page you add later),
// so every page has the same sidebar, login check and auto-logout.
//
// To connect a new page: put its file name in PAGES below. That's the only edit needed.

(function () {
  'use strict';

  const LOGIN_URL = '../Login Page/Login.html';
  const IDLE_MS = 10 * 60 * 1000; // auto-logout after 10 minutes of inactivity
  const NAV_COLLAPSED_KEY = 'bb_nav_collapsed';
  const navPreferenceKey = role => `${NAV_COLLAPSED_KEY}:${String(role || 'guest').toLowerCase()}`;

  function readNavigationPreference(role) {
    try {
      return sessionStorage.getItem(navPreferenceKey(role)) === '1';
    } catch (_) {
      return false;
    }
  }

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
      ['dash', 'Dashboard', 'Home'],
      ['orders', 'Order/POS', 'POS'],
      ['inv', 'Inventory', 'Inventory'],
      ['tx', 'Transactions', 'Sales'],
      ['exp', 'Expense and Costing', 'Costs']
    ],
    Barista: [
      ['orders', 'Order/POS', 'POS'],
      ['inv', 'Inventory', 'Inventory']
    ],
    Admin: [
      ['settings', 'System Maintenance', 'Settings']
    ]
  };

  const ICON = {
    dash: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    orders: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3"/>',
    inv: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
    tx: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    exp: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>'
  };

  const ico = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

  // ---------- Styles (injected once, scoped to .side so they never clash with a page's own CSS) ----------
  const CSS = `
.side{position:sticky;top:0;align-self:flex-start;height:100vh;height:100dvh;overflow:hidden;width:180px;flex-shrink:0;background:#1f5459;color:#f3ede2;padding:16px 12px;display:flex;flex-direction:column;gap:4px;font:12px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;box-sizing:border-box}
.side *{box-sizing:border-box}
.side .brandbox{display:block;padding:0}
.side [data-nav-toggle]{width:44px;height:44px;align-self:flex-end;justify-content:center;padding:0;margin:0 0 8px;border:0;border-radius:10px;background:rgba(255,255,255,.12)}
.side .brandbox img{width:72px;height:72px;border-radius:50%;display:block;margin:0 0 14px 2px;object-fit:cover;background:#fbf8f1}
.side .brandbox span{display:none}
.side nav,.side .foot{display:flex;flex-direction:column;gap:4px}
.side nav{flex:1}
.side a,.side button{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;background:none;color:inherit;padding:9px 12px;margin:0;border-radius:10px;cursor:pointer;transition:background .2s;font:inherit;text-decoration:none}
.side a:hover,.side button:hover{background:rgba(255,255,255,.12)}
.side a.on{background:#f2ecdf;color:#1f5459;font-weight:600}
body.bb-nav-expanded .side a.on{background:#f2ecdf;color:#1f5459;font-weight:600}
.side a:focus-visible,.side button:focus-visible{outline:3px solid #fff;outline-offset:1px}
.side .ic{width:18px;height:18px;flex:0 0 18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.side [data-nav-toggle]:hover{background:rgba(255,255,255,.2)}
.side [data-nav-toggle] .ic{width:20px;height:20px}
.side .pbar,.side .pmore{display:none}
/* Desktop can collapse to an icon rail; tablets start as an icon rail and expand on demand. */
@media(min-width:1025px){body.bb-nav-collapsed .side{width:64px;align-items:center;padding:12px 8px}body.bb-nav-collapsed .side [data-nav-toggle]{align-self:center}body.bb-nav-collapsed .side .brandbox img{width:40px;height:40px;margin:0 0 12px}body.bb-nav-collapsed .side .full{display:none}body.bb-nav-collapsed .side a,body.bb-nav-collapsed .side .foot button{width:40px;height:40px;justify-content:center;padding:0}body.bb-nav-collapsed .side nav,body.bb-nav-collapsed .side .foot{align-items:center;width:100%}}
@media(max-width:1024px) and (min-width:761px){.side{width:64px;align-items:center;padding:12px 8px}.side [data-nav-toggle]{align-self:center}.side .brandbox img{width:40px;height:40px;margin:0 0 12px}.side .full{display:none}.side a,.side .foot button{width:40px;height:40px;justify-content:center;padding:0;background:rgba(255,255,255,.08)}.side a.on{background:#f2ecdf}.side .ic{width:20px;height:20px}.side nav,.side .foot{align-items:center;width:100%}body.bb-nav-expanded .side{width:180px;align-items:stretch;padding:16px 12px}body.bb-nav-expanded .side [data-nav-toggle]{align-self:flex-end}body.bb-nav-expanded .side .brandbox img{width:72px;height:72px;margin:0 0 14px 2px}body.bb-nav-expanded .side .full{display:inline}body.bb-nav-expanded .side a,body.bb-nav-expanded .side .foot button{width:100%;height:auto;justify-content:flex-start;padding:9px 12px;background:none}body.bb-nav-expanded .side nav,body.bb-nav-expanded .side .foot{align-items:stretch;width:100%}}
/* phone: bottom navigation (Home / POS / Inventory / More) */
@media(max-width:760px){
  body{padding-bottom:64px}
  .side{position:fixed;left:0;right:0;bottom:0;top:auto;z-index:50;width:auto;height:calc(54px + env(safe-area-inset-bottom,0px));overflow:visible;padding:0 0 env(safe-area-inset-bottom,0px);flex-direction:row;align-items:center;gap:0;box-shadow:0 -4px 16px rgba(42,29,21,.18)}
  .side .brandbox,.side nav,.side .foot,.side [data-nav-toggle]{display:none}
  .side .pbar{display:flex;justify-content:space-around;align-items:center;width:100%}
  .side .pbar a,.side .pbar button{flex-direction:column;justify-content:center;gap:3px;width:auto;min-width:52px;min-height:48px;padding:5px 9px;border-radius:12px;font-size:10px;background:none}
  .side .pbar .ic{width:20px;height:20px}
  .side .pbar .on{background:#f2ecdf;color:#1f5459;font-weight:600}
  .side .pmore{position:absolute;right:8px;bottom:62px;background:#fff;color:#2a1d15;border-radius:14px;box-shadow:0 8px 24px rgba(42,29,21,.28);padding:6px;min-width:190px;flex-direction:column}
  .side .pmore.open{display:flex}
  .side .pmore a,.side .pmore button{color:#2a1d15;font-size:13px;padding:10px 12px;flex-direction:row;background:none}
  .side .pmore a.on{background:#f2ecdf;color:#1f5459}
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
      try { Object.keys(NAV).forEach(role => sessionStorage.removeItem(navPreferenceKey(role))); } catch (_) { /* storage may be unavailable */ }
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
    const tablet = window.matchMedia('(min-width: 761px) and (max-width: 1024px)').matches;
    const navCollapsed = readNavigationPreference(me && me.role);
    document.body.classList.toggle('bb-nav-collapsed', navCollapsed);
    document.body.classList.toggle('bb-nav-expanded', !navCollapsed && tablet);

    const item = (n) => {
      const href = PAGES[n[0]];
      const on = n[0] === active;
      return `<a href="${esc(href)}" class="${on ? 'on' : ''}"${on ? ' aria-current="page"' : ''}>${ico(n[0])}<span class="full">${esc(n[1])}</span></a>`;
    };

    // For the Owner, Settings sits in the footer (desktop/tablet) next to Log out
    function ownerFoot(n) { return n[0] === 'settings' && me && me.role === 'Owner'; }
    const first = nav.slice(0, 3), rest = nav.slice(3);
    const moreOn = rest.some((n) => n[0] === active);
    const pitem = (n, inMore) => {
      const on = n[0] === active;
      return `<a href="${esc(PAGES[n[0]])}" class="${on ? 'on' : ''}">${ico(n[0])}<span>${esc(inMore ? n[1] : (n[2] || n[1]))}</span></a>`;
    };
    return `<aside class="side" id="bbSidebar">
      <button class="nav-toggle" type="button" data-nav-toggle aria-controls="bbSidebar" aria-expanded="${!navCollapsed}" aria-label="${navCollapsed ? 'Expand' : 'Collapse'} navigation" title="${navCollapsed ? 'Expand navigation' : 'Collapse navigation'}">
        <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18 9 12l6-6M20 4v16"/></svg>
      </button>
      <div class="brandbox">
        <img src="${esc(logo)}" alt="Brews &amp; Blessings">
        <span>Brews &amp; Blessings</span>
      </div>
      <nav aria-label="Main">
        ${nav.filter((n) => !ownerFoot(n)).map(item).join('')}
      </nav>
      <div class="foot">
        ${nav.filter(ownerFoot).map(item).join('')}
        <button type="button" data-nav-out>${ico('out')}<span class="full">Log out</span></button>
      </div>
      <div class="pbar">
        ${first.map((n) => pitem(n, false)).join('')}
        <button type="button" data-nav-more class="${moreOn ? 'on' : ''}" aria-haspopup="true"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg><span>More</span></button>
      </div>
      <div class="pmore" id="bbMore">
        ${rest.map((n) => pitem(n, true)).join('')}
        <button type="button" data-nav-out>${ico('out')}<span>Log out</span></button>
      </div>
    </aside>
    `;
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
    const app = document.querySelector('.app');
    if (app) app.insertAdjacentHTML('afterbegin', sidebar(active));
    else document.body.insertAdjacentHTML('afterbegin', sidebar(active));
    syncNavigationState();
    startIdle();
    return me;
  }

  function syncNavigationState(collapsed) {
    const tablet = window.matchMedia('(min-width: 761px) and (max-width: 1024px)').matches;
    if (collapsed === undefined) collapsed = readNavigationPreference(getSessionUser()?.role);
    document.body.classList.toggle('bb-nav-collapsed', !!collapsed);
    document.body.classList.toggle('bb-nav-expanded', !collapsed && tablet);
    const toggle = document.querySelector('[data-nav-toggle]');
    if (toggle) {
      toggle.setAttribute('aria-expanded', String(!collapsed));
      toggle.setAttribute('aria-label', collapsed ? 'Expand navigation' : 'Collapse navigation');
      toggle.title = collapsed ? 'Expand navigation' : 'Collapse navigation';
      toggle.innerHTML = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${collapsed ? 'm9 6 6 6-6 6' : 'm15 6-6 6 6 6'}M20 4v16"/></svg>`;
    }
  }


  // ---------- Sidebar navigation ----------
  document.addEventListener('click', (e) => {

    if (e.target.closest('[data-nav-toggle]')) {
      const collapsed = !document.body.classList.contains('bb-nav-collapsed');
      try { sessionStorage.setItem(navPreferenceKey(getSessionUser()?.role), collapsed ? '1' : '0'); } catch (error) { /* preference remains for this page */ }
      syncNavigationState(collapsed);
      return;
    }

    const more = e.target.closest('[data-nav-more]');
    const pm = document.getElementById('bbMore');
    if (more && pm) { pm.classList.toggle('open'); return; }
    if (pm && !e.target.closest('.pmore')) pm.classList.remove('open');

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

  window.addEventListener('resize', () => syncNavigationState());

  injectCSS();

  window.BBNav = { requireLogin, getSessionUser, canSee, homeFor, sidebar, mount, startIdle, logout, LOGIN_URL };
})();
