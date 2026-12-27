const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const root = __dirname;
const db = new DatabaseSync(process.env.DB_PATH || path.join(root, 'conference.sqlite'));
if (!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").get()) db.exec(fs.readFileSync(path.join(root,'database/schema.sql'),'utf8'));
const sessions = new Map();
const hash = (password, salt = crypto.randomBytes(16).toString('hex')) => `${salt}:${crypto.scryptSync(password,salt,64).toString('hex')}`;
const verify = (password, stored) => { const [salt, key] = stored.split(':'); const a = Buffer.from(key,'hex'), b = Buffer.from(hash(password,salt).split(':')[1],'hex'); return a.length === b.length && crypto.timingSafeEqual(a,b); };
const rooms = ['Аудитория','Коворкинг','Кинозал'];
const payments = ['При очном посещении','Перевод по СБП'];
const statuses = ['Новая','Мероприятие назначено','Завершено'];
const publicFiles = new Set(['index.html','register.html','login.html','request.html','requests.html','admin.html','assets/styles.css','assets/app.js']);
function send(res, code, data) { res.writeHead(code, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}); res.end(JSON.stringify(data)); }
function userOf(req) { const token = (req.headers.cookie || '').split(';').map(x=>x.trim()).find(x=>x.startsWith('session='))?.slice(8); const s = sessions.get(token); if (!s || s.expires < Date.now()) { sessions.delete(token); return null; } return s.user; }
function session(res,user) { const token=crypto.randomBytes(32).toString('hex'); sessions.set(token,{user,expires:Date.now()+86400000}); res.setHeader('Set-Cookie',`session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${process.env.COOKIE_SECURE === '1' ? '; Secure' : ''}`); }
async function body(req) { let s=''; for await (const chunk of req) { s+=chunk; if(s.length>16384) throw Error('body too large'); } return JSON.parse(s || '{}'); }
function validDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s && s >= new Date().toISOString().slice(0,10); }
const server = http.createServer(async (req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  try {
    const url=new URL(req.url,'http://localhost'), p=url.pathname, method=req.method;
    if (!p.startsWith('/api/')) { const file=p==='/'?'index.html':p.slice(1); if(method!=='GET' || !publicFiles.has(file)) return send(res,404,{error:'Не найдено'}); res.writeHead(200,{'Content-Type':file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'}); return fs.createReadStream(path.join(root,file)).pipe(res); }
    if (method !== 'GET' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return send(res,403,{error:'Недопустимый источник'});
    const user=userOf(req);
    if (p==='/api/session' && method==='GET') return send(res,200,{user});
    if (p==='/api/register' && method==='POST') {
      const d=await body(req); if(typeof d.login!=='string'||!/^[A-Za-z0-9]{6,}$/.test(d.login)||typeof d.password!=='string'||d.password.length<8||d.password.length>256||typeof d.fullname!=='string'||!/^[А-Яа-яЁё -]{5,}$/.test(d.fullname)||!/^8\(\d{3}\)\d{3}-\d{2}-\d{2}$/.test(d.phone||'')||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email||'')) return send(res,400,{error:'Проверьте поля регистрации'});
      if(d.login.toLowerCase()==='conf2027') return send(res,409,{error:'Логин занят'});
      try { const id=db.prepare('INSERT INTO users(login,password_hash,full_name,phone,email) VALUES(?,?,?,?,?)').run(d.login,hash(d.password),d.fullname,d.phone,d.email).lastInsertRowid; const u={id:Number(id),login:d.login,fullname:d.fullname}; session(res,u); return send(res,201,{user:u}); } catch { return send(res,409,{error:'Логин или e-mail уже занят'}); }
    }
    if(p==='/api/login' && method==='POST') { const d=await body(req); if(typeof d.login!=='string'||typeof d.password!=='string'||d.password.length>256) return send(res,400,{error:'Введите логин и пароль'}); if(d.login==='Conf2027' && d.password===(process.env.ADMIN_PASSWORD || 'Demo77')) { const u={admin:true,login:'Conf2027',fullname:'Администратор'}; session(res,u); return send(res,200,{user:u}); } const row=db.prepare('SELECT * FROM users WHERE login=?').get(d.login); if(!row || !verify(d.password,row.password_hash)) return send(res,401,{error:'Неверный логин или пароль'}); const u={id:row.id,login:row.login,fullname:row.full_name}; session(res,u); return send(res,200,{user:u}); }
    if(p==='/api/logout' && method==='POST') { const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('session='))?.slice(8); sessions.delete(token); res.setHeader('Set-Cookie','session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'); return send(res,200,{ok:true}); }
    if(!user) return send(res,401,{error:'Войдите в аккаунт'});
    if(p==='/api/requests' && method==='GET') return send(res,200,{requests:db.prepare('SELECT r.*, v.body AS review FROM requests r LEFT JOIN reviews v ON v.request_id=r.id WHERE r.user_id=? ORDER BY r.id DESC').all(user.id||0)});
    if(p==='/api/requests' && method==='POST') { const d=await body(req); if(!user.id||!rooms.includes(d.room)||!payments.includes(d.payment)||!validDate(d.date)) return send(res,400,{error:'Проверьте данные заявки'}); const id=db.prepare('INSERT INTO requests(user_id,room,start_date,payment_method) VALUES(?,?,?,?)').run(user.id,d.room,d.date,d.payment).lastInsertRowid; return send(res,201,{id:Number(id)}); }
    if(p==='/api/admin/requests' && method==='GET') { if(!user.admin) return send(res,403,{error:'Нет доступа'}); return send(res,200,{requests:db.prepare('SELECT r.*, u.full_name, v.body AS review FROM requests r JOIN users u ON u.id=r.user_id LEFT JOIN reviews v ON v.request_id=r.id ORDER BY r.id DESC').all()}); }
    if(p==='/api/admin/requests' && method==='PATCH') { if(!user.admin) return send(res,403,{error:'Нет доступа'}); const d=await body(req); if(!statuses.includes(d.status)) return send(res,400,{error:'Недопустимый статус'}); const result=db.prepare('UPDATE requests SET status=? WHERE id=?').run(d.status,Number(d.id)); return send(res,result.changes?200:404,{ok:!!result.changes}); }
    if(p==='/api/reviews' && method==='POST') { const d=await body(req); if(!user.id||typeof d.body!=='string'||!d.body.trim()||d.body.length>2000) return send(res,400,{error:'Введите отзыв до 2000 символов'}); const r=db.prepare("SELECT id FROM requests WHERE id=? AND user_id=? AND status='Завершено'").get(Number(d.id),user.id); if(!r) return send(res,403,{error:'Отзыв доступен только после завершения'}); db.prepare('INSERT INTO reviews(request_id,user_id,body) VALUES(?,?,?) ON CONFLICT(request_id) DO UPDATE SET body=excluded.body').run(r.id,user.id,d.body.trim()); return send(res,200,{ok:true}); }
    return send(res,404,{error:'Не найдено'});
  } catch { if(!res.headersSent) send(res,400,{error:'Некорректный запрос'}); else res.end(); }
});
if(require.main===module) server.listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1',()=>console.log('Сайт: http://127.0.0.1:'+server.address().port));
module.exports={server,db};
