const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

test('registration form exposes required fields and validation hooks', () => {
  const html = read('register.html');
  for (const id of ['reg-login', 'reg-password', 'reg-fullname', 'reg-phone', 'reg-email', 'reg-submit']) assert.match(html, new RegExp(`data-testid=["']${id}["']`));
  assert.match(html, /required/); assert.match(html, /minlength=["']8/);
});
test('login form exposes required test ids', () => { const html = read('login.html'); for (const id of ['login-login', 'login-password', 'login-submit']) assert.match(html, new RegExp(`data-testid=["']${id}["']`)); });
test('request pages expose the required request and review controls', () => { const create = read('request.html'), list = read('requests.html'); for (const id of ['req-room', 'req-date', 'req-payment', 'req-submit']) assert.match(create, new RegExp(`data-testid=["']${id}["']`)); for (const id of ['reqlist', 'req-review']) assert.match(list, new RegExp(`data-testid=["']${id}["']`)); });
test('admin page exposes rows and status selector', () => { const html = read('admin.html'), js = read('assets/app.js'); assert.match(html, /data-testid=["']admin-row["']/); assert.match(html, /data-testid=["']admin-status["']/); assert.match(js, /data-testid="admin-row"/); assert.match(js, /data-testid="admin-status"/); });
test('database deliverables include schema, ER diagram, and ten SQL statements', () => { const sql = read('database/queries.sql'); assert.equal((sql.match(/;\s*(?:\r?\n|$)/g) || []).length, 10); assert.ok(fs.existsSync(path.join(root, 'database', 'schema.sql'))); assert.ok(fs.existsSync(path.join(root, 'database', 'er-diagram.svg'))); });
test('server implements database-backed authentication, requests, reviews, and admin status changes', () => {
  const server = read('server.cjs');
  for (const route of ['/api/register', '/api/login', '/api/logout', '/api/requests', '/api/admin/requests', '/api/reviews']) assert.ok(server.includes(route), `missing ${route}`);
  assert.match(server, /scrypt|pbkdf2/); assert.match(server, /HttpOnly/); assert.match(server, /Conf2027/); assert.match(server, /Demo77/);
});
