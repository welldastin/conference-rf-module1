const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function demoApi(path, method, data={}) {
  const read=k=>JSON.parse(localStorage.getItem('demo-'+k)||'[]'), save=(k,v)=>localStorage.setItem('demo-'+k,JSON.stringify(v));
  const current=()=>JSON.parse(sessionStorage.getItem('demo-user')||'null'), set=u=>sessionStorage.setItem('demo-user',JSON.stringify(u));
  const users=read('users'), requests=read('requests'), user=current();
  if(path==='/session') return {user};
  if(path==='/register') { if(users.some(u=>u.login.toLowerCase()===data.login.toLowerCase())) throw Error('Логин занят'); const u={id:Date.now(),login:data.login,fullname:data.fullname,password:data.password}; users.push(u);save('users',users);set({id:u.id,login:u.login,fullname:u.fullname});return {user:current()}; }
  if(path==='/login') { const u=data.login==='Conf2027'&&data.password==='Demo77'?{admin:true,login:'Conf2027'}:users.find(u=>u.login===data.login&&u.password===data.password); if(!u) throw Error('Неверный логин или пароль');set({id:u.id,login:u.login,fullname:u.fullname,admin:u.admin});return {user:current()}; }
  if(path==='/logout'){sessionStorage.removeItem('demo-user');return {ok:true};}
  if(!user) throw Error('Войдите в аккаунт');
  if(path==='/requests'&&method==='GET') return {requests:requests.filter(r=>r.user_id===user.id)};
  if(path==='/requests'&&method==='POST'&&user.id){requests.push({id:Date.now(),user_id:user.id,full_name:user.fullname,room:data.room,start_date:data.date,payment_method:data.payment,status:'Новая'});save('requests',requests);return {ok:true};}
  if(path==='/admin/requests'&&user.admin){if(method==='GET')return {requests};const r=requests.find(r=>r.id===data.id);if(!r)throw Error('Заявка не найдена');r.status=data.status;save('requests',requests);return {ok:true};}
  if(path==='/reviews'){const r=requests.find(r=>r.id===data.id&&r.user_id===user.id&&r.status==='Завершено');if(!r||!data.body.trim())throw Error('Проверьте отзыв');r.review=data.body.trim();save('requests',requests);return {ok:true};}
  throw Error('Нет доступа');
}
async function api(path, method='GET', data) {
  if(location.protocol==='file:' || location.hostname.endsWith('github.io')) return demoApi(path,method,data);
  const res=await fetch('/api'+path,{method,headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined});
  const result=await res.json(); if(!res.ok) throw Error(result.error || 'Ошибка запроса'); return result;
}
function notice(form, text){ const el=form.querySelector('#form-message'); if(el) el.textContent=text; }
function bindForm(selector, handler){const form=$(selector); if(!form)return; form.addEventListener('submit',async e=>{e.preventDefault(); notice(form,''); const data=Object.fromEntries(new FormData(form)); let valid=true; for(const input of form.querySelectorAll('input,select,textarea')){const error=form.querySelector(`[data-error="${input.name}"]`); if(error)error.textContent=input.validity.valid?'':input.validationMessage || 'Проверьте поле'; if(!input.validity.valid)valid=false;} if(!valid)return; try{await handler(data,form);}catch(err){notice(form,err.message);} });}
bindForm('#register-form',async data=>{await api('/register','POST',data); location.href='requests.html';});
bindForm('#login-form',async data=>{const {user}=await api('/login','POST',data); location.href=user.admin?'admin.html':'requests.html';});
bindForm('#request-form',async data=>{await api('/requests','POST',data); location.href='requests.html';});
async function init(){
  const list=$('#requests-list'), admin=$('#admin-list'), form=$('#request-form');
  if(!list&&!admin&&!form)return;
  try {
    const {user}=await api('/session'); if(!user || (admin&&!user.admin)){location.href='login.html';return;}
    if(list){
      const {requests}=await api('/requests');
      list.innerHTML=requests.length?requests.map(r=>`<article class="request-item"><div><strong>${esc(r.room)}</strong>${esc(r.start_date)}</div><div>${esc(r.payment_method)}</div><span class="pill">${esc(r.status)}</span>${r.status==='Завершено'?`<button class="review-choice" data-id="${r.id}">${r.review?'Изменить отзыв':'Оставить отзыв'}</button>`:''}</article>`).join(''):'<p>Заявок пока нет. Создайте первую заявку.</p>';
      const review=$('#req-review'), save=$('#review-submit'), msg=$('#review-message'); let selected=null;
      review.disabled=true;save.disabled=true;
      list.addEventListener('click',e=>{const b=e.target.closest('.review-choice');if(!b)return; selected=Number(b.dataset.id);review.value=requests.find(r=>r.id===selected)?.review||'';review.disabled=false;save.disabled=false;review.focus();});
      save.addEventListener('click',async()=>{try{await api('/reviews','POST',{id:selected,body:review.value});msg.textContent='Отзыв сохранён.';}catch(e){msg.textContent=e.message;}});
    }
    if(admin){const {requests}=await api('/admin/requests'); admin.innerHTML=requests.length?requests.map(r=>`<article class="request-item" data-testid="admin-row"><div><strong>${esc(r.room)}</strong>${esc(r.full_name)} · ${esc(r.start_date)}</div><div>${esc(r.payment_method)}</div><label>Статус <select data-testid="admin-status" data-id="${r.id}">${['Новая','Мероприятие назначено','Завершено'].map(s=>`<option${s===r.status?' selected':''}>${s}</option>`).join('')}</select></label><span class="status-message" role="status"></span></article>`).join(''):'<p>Заявок пока нет.</p>';
      admin.addEventListener('change',async e=>{const s=e.target;if(!s.matches('[data-testid="admin-status"]'))return;const r=requests.find(x=>x.id===Number(s.dataset.id)), msg=s.closest('article').querySelector('.status-message');try{await api('/admin/requests','PATCH',{id:r.id,status:s.value});r.status=s.value;msg.textContent='Сохранено';}catch(err){s.value=r.status;msg.textContent=err.message;}});
    }
  } catch(e){const target=list||admin||form;target.insertAdjacentText('beforeend','Не удалось загрузить данные: '+e.message);}
}
document.querySelectorAll('[data-logout]').forEach(b=>b.addEventListener('click',async e=>{e.preventDefault();await api('/logout','POST');location.href='login.html';}));
init();
