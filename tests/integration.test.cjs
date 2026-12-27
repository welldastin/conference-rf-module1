const test=require('node:test');
const assert=require('node:assert/strict');
process.env.DB_PATH=':memory:';
const {server,db}=require('../server.cjs');
test('database-backed booking lifecycle and access controls',async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${server.address().port}`;
 const call=async(path,method='GET',body,cookie='')=>{const r=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],data:await r.json()};};
 try {
  assert.equal((await call('/api/requests')).status,401);
  const user={login:'testuser1',password:'password123',fullname:'Аллаев Сердар Гурбанмырадович',phone:'8(900)123-45-67',email:'test@example.com'};
  const reg=await call('/api/register','POST',user);assert.equal(reg.status,201);
  assert.equal((await call('/api/register','POST',user)).status,409);
  assert.equal((await call('/api/admin/requests','GET',null,reg.cookie)).status,403);
  const date=new Date(Date.now()+86400000).toISOString().slice(0,10);
  const req=await call('/api/requests','POST',{room:'Аудитория',date,payment:'Перевод по СБП'},reg.cookie);assert.equal(req.status,201);
  assert.equal((await call('/api/reviews','POST',{id:req.data.id,body:'Хорошо'},reg.cookie)).status,403);
  const admin=await call('/api/login','POST',{login:'Conf2027',password:'Demo77'});assert.equal(admin.status,200);
  assert.equal((await call('/api/admin/requests','PATCH',{id:req.data.id,status:'Завершено'},admin.cookie)).status,200);
  assert.equal((await call('/api/reviews','POST',{id:req.data.id,body:'Хорошо'},reg.cookie)).status,200);
  assert.equal((await call('/api/requests','GET',null,reg.cookie)).data.requests[0].review,'Хорошо');
  await call('/api/logout','POST',{},reg.cookie);assert.equal((await call('/api/requests','GET',null,reg.cookie)).status,401);
 } finally {await new Promise(resolve=>server.close(resolve));db.close();}
});
