document.getElementById('f').addEventListener('submit', async e => {
  e.preventDefault();
  const msg = document.getElementById('msg'), btn = document.getElementById('go');
  msg.innerHTML = ''; btn.disabled = true;
  try {
    const r = await fetch('/api/admin/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: e.target.email.value, password: e.target.password.value })
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 429 ? 'Trop de tentatives. Réessayez plus tard.' : (d.error || 'Erreur'));
    location.href = '/admin/';
  } catch (ex) {
    const div = document.createElement('div'); div.className = 'alert err'; div.textContent = ex.message; msg.appendChild(div);
    btn.disabled = false;
  }
});
