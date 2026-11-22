// Login page. Checks the username and password against the PostgreSQL database through the server (api.js).
const DASHBOARD = '../Dashboard/Dashboard.html';
const card = document.getElementById('lf'), btn = card.querySelector('.go');
const form = card, err = document.getElementById('err'), note = document.getElementById('notice'), pw = form.p;

if (sessionStorage.me) location.replace(DASHBOARD); // already logged in

const msg = sessionStorage.notice;
if (msg) { note.textContent = msg; note.hidden = false; sessionStorage.removeItem('notice'); }

// Shake the card when a login fails.
const fail = text => { err.textContent = text; card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); };

form.addEventListener('submit', async e => {
  e.preventDefault();
  const u = form.u.value.trim(), p = pw.value;
  err.textContent = '';
  if (!u || !p) {
    fail(!u ? 'Enter your username.' : 'Enter your password.');
    (!u ? form.u : pw).focus();
    return;
  }
  btn.disabled = true; btn.textContent = 'Logging in...';
  try {
    await BBApi.login(u, p);            // saves the token + sessionStorage.me (nav.js reads it)
    setTimeout(() => location.href = DASHBOARD, 450);
  } catch (error) {
    btn.disabled = false; btn.textContent = 'Log in';   // change to match your button's original text
    fail(error.message === 'Failed to fetch'
      ? 'Cannot reach the server. Is it running (npm start)?'
      : error.message);
    pw.value = ''; pw.focus();
  }
});