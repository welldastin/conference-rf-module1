const DB = {
  users: () => JSON.parse(localStorage.getItem('conf-users') || '[]'),
  saveUsers: (value) => localStorage.setItem('conf-users', JSON.stringify(value)),
  requests: () => JSON.parse(localStorage.getItem('conf-requests') || '[]'),
  saveRequests: (value) => localStorage.setItem('conf-requests', JSON.stringify(value)),
  current: () => JSON.parse(sessionStorage.getItem('conf-session') || 'null'),
  setCurrent: (user) => sessionStorage.setItem('conf-session', JSON.stringify(user)),
  logout: () => { sessionStorage.removeItem('conf-session'); location.href = 'login.html'; }
};
const showError = (form, name, message) => { const target = form.querySelector(`[data-error="${name}"]`); if (target) target.textContent = message; };
const message = (form, text) => { const target = form.querySelector('#form-message'); if (target) target.textContent = text; };
const valid = (input) => { input.setCustomValidity(''); if (!input.checkValidity()) { input.reportValidity(); return false; } return true; };
const activeUser = () => DB.current();
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

const register = document.querySelector('#register-form');
if (register) register.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(register));
  const rules = { login: /^[A-Za-z0-9]{6,}$/, password: /^.{8,}$/, fullname: /^[А-Яа-яЁё -]{5,}$/, phone: /^8\([0-9]{3}\)[0-9]{3}-[0-9]{2}-[0-9]{2}$/, email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ };
  let ok = true;
  for (const [key, regex] of Object.entries(rules)) { const input = register.elements[key]; const good = regex.test((data[key] || '').trim()); input.setCustomValidity(good ? '' : 'Проверьте формат поля'); showError(register, key, good ? '' : 'Проверьте формат поля'); if (!good) { input.reportValidity(); ok = false; } }
  if (!ok) return;
  const users = DB.users();
  if (users.some((user) => user.login.toLowerCase() === data.login.toLowerCase())) { showError(register, 'login', 'Этот логин уже занят'); message(register, 'Выберите другой логин.'); return; }
  users.push({ login: data.login, password: data.password, fullname: data.fullname, phone: data.phone, email: data.email }); DB.saveUsers(users); DB.setCurrent({ login: data.login, fullname: data.fullname }); location.href = 'requests.html';
});

const loginForm = document.querySelector('#login-form');
if (loginForm) loginForm.addEventListener('submit', (event) => {
  event.preventDefault(); const data = Object.fromEntries(new FormData(loginForm));
  if (!data.login || !data.password) { message(loginForm, 'Введите логин и пароль.'); return; }
  if (data.login === 'Conf2027' && data.password === 'Demo77') { DB.setCurrent({ login: data.login, fullname: 'Администратор', admin: true }); location.href = 'admin.html'; return; }
  const user = DB.users().find((item) => item.login === data.login && item.password === data.password);
  if (!user) { message(loginForm, 'Неверный логин или пароль.'); return; }
  DB.setCurrent({ login: user.login, fullname: user.fullname }); location.href = 'requests.html';
});

const requestForm = document.querySelector('#request-form');
if (requestForm) {
  const user = activeUser(); if (!user) location.href = 'login.html';
  requestForm.addEventListener('submit', (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(requestForm));
    if (!data.room || !data.date || !data.payment) { message(requestForm, 'Заполните все поля заявки.'); return; }
    if (new Date(`${data.date}T00:00:00`) < new Date(new Date().toDateString())) { message(requestForm, 'Выберите сегодняшнюю или будущую дату.'); return; }
    const requests = DB.requests(); requests.push({ id: crypto.randomUUID(), login: user.login, fullname: user.fullname, room: data.room, date: data.date, payment: data.payment, status: 'Новая', review: '' }); DB.saveRequests(requests); location.href = 'requests.html';
  });
}

const requestList = document.querySelector('#requests-list');
if (requestList) {
  const user = activeUser(); if (!user) location.href = 'login.html';
  const own = DB.requests().filter((item) => item.login === user.login);
  requestList.innerHTML = own.length ? own.map((item) => `<article class="request-item"><div><strong>${escapeHtml(item.room)}</strong>${escapeHtml(item.date)}</div><div>${escapeHtml(item.payment)}</div><span class="pill ${item.status === 'Новая' ? 'new' : item.status === 'Завершено' ? 'done' : ''}">${escapeHtml(item.status)}</span><span>${item.review ? 'Отзыв сохранён' : ''}</span></article>`).join('') : '<p>Заявок пока нет. Создайте первую заявку на площадку.</p>';
  const review = document.querySelector('#req-review'); const completed = own.find((item) => item.status === 'Завершено'); review.disabled = !completed; document.querySelector('#review-submit').disabled = !completed;
  document.querySelector('#review-submit').addEventListener('click', () => { if (!completed || !review.value.trim()) { document.querySelector('#review-message').textContent = completed ? 'Напишите отзыв перед сохранением.' : 'Оставить отзыв можно после завершения мероприятия.'; return; } const all = DB.requests(); const target = all.find((item) => item.id === completed.id); target.review = review.value.trim(); DB.saveRequests(all); document.querySelector('#review-message').textContent = 'Отзыв сохранён.'; });
}

const adminList = document.querySelector('#admin-list');
if (adminList) {
  const user = activeUser(); if (!user || !user.admin) location.href = 'login.html';
  const render = () => { const all = DB.requests(); adminList.innerHTML = all.length ? all.map((item) => `<article class="request-item" data-testid="admin-row"><div><strong>${escapeHtml(item.room)}</strong>${escapeHtml(item.fullname)} · ${escapeHtml(item.date)}</div><div>${escapeHtml(item.payment)}</div><label>Статус <select data-testid="admin-status" data-id="${escapeHtml(item.id)}"><option${item.status === 'Новая' ? ' selected' : ''}>Новая</option><option${item.status === 'Мероприятие назначено' ? ' selected' : ''}>Мероприятие назначено</option><option${item.status === 'Завершено' ? ' selected' : ''}>Завершено</option></select></label><span>${escapeHtml(item.review || '')}</span></article>`).join('') : '<p>Заявок пока нет.</p>'; };
  render(); adminList.addEventListener('change', (event) => { if (!event.target.matches('[data-testid="admin-status"]')) return; const all = DB.requests(); const item = all.find((entry) => entry.id === event.target.dataset.id); if (item) { item.status = event.target.value; DB.saveRequests(all); } });
}

document.querySelectorAll('[data-logout]').forEach((button) => button.addEventListener('click', DB.logout));
