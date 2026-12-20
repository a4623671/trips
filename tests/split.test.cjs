// 分帳的計算：平分、按份數、各自金額、換匯、合併兩支手機的帳、最少轉帳
const test=require('node:test'); const assert=require('node:assert');
const C=require('../split.js');
test('equal split and settle',()=>{
  const d=C.empty();
  ['帆','年','掐臉'].forEach((n,i)=>d.members[n]={ts:'2026-12-11T00:00:0'+i});
  d.entries.a={id:'a',ts:'1',amt:3000,cur:'JPY',payer:'帆',mode:'eq',parts:{'帆':1,'年':1,'掐臉':1}};
  const b=C.balances(d,'JPY'); assert.equal(Math.round(b.bal['帆']),2000); assert.equal(Math.round(b.bal['年']),-1000);
  const p=C.settle(b.bal,1); assert.equal(p.length,2); assert.ok(p.every(x=>x.to==='帆'&&x.amt===1000));
});
test('shares weights and exact amounts',()=>{
  assert.deepEqual(C.shares({amt:900,mode:'shr',parts:{a:2,b:1}}),{a:600,b:300});
  assert.deepEqual(C.shares({amt:900,mode:'amt',parts:{a:500,b:400}}),{a:500,b:400});
  assert.deepEqual(C.shares({amt:900,mode:'eq',parts:{a:1,b:0}}),{a:900});
});
test('convert to TWD and missing rate',()=>{
  const d=C.empty(); d.members.a={ts:'1'}; d.members.b={ts:'2'};
  d.entries.x={ts:'1',amt:1000,cur:'JPY',payer:'a',mode:'eq',parts:{a:1,b:1}};
  let r=C.balances(d,'TWD'); assert.deepEqual(r.missing,['JPY']);
  d.rates={ts:'1',JPY:0.21,USD:32};
  r=C.balances(d,'TWD'); assert.equal(Math.round(r.bal.a),105); assert.equal(r.missing.length,0);
  d.entries.y={ts:'2',amt:10,cur:'USD',payer:'b',mode:'eq',parts:{a:1,b:1}};
  r=C.balances(d,'JPY'); assert.ok(Math.abs(r.bal.b-(10*32/0.21/2-500))<1e-6);
});
test('merge keeps newest per key and deletions',()=>{
  const a=C.empty(), b=C.empty();
  a.entries.x={ts:'2026-12-11T01',amt:100,cur:'JPY',payer:'a',parts:{a:1}};
  b.entries.x={ts:'2026-12-11T02',del:true};
  b.entries.y={ts:'2026-12-11T01',amt:50,cur:'JPY',payer:'a',parts:{a:1}};
  const m=C.merge(a,b); assert.equal(m.entries.x.del,true); assert.ok(m.entries.y);
  assert.equal(C.liveEntries(m).length,1);
});
test('settle rounding produces no dust transfers',()=>{
  const p=C.settle({a:333.4,b:-166.7,c:-166.7},1); assert.equal(p.length,2);
});
test('settle pays match balances after rounding',()=>{
  const p=C.settle({帆:69,掐臉:292.5,年:-361.5},1);
  assert.deepEqual(p,[{from:'年',to:'掐臉',amt:293},{from:'年',to:'帆',amt:69}]);
});
test('auto fx: per-entry day rate and nearest earlier day',()=>{
  const r=C.fxFromTwd({date:'2026-12-10',twd:{jpy:4.87715358,usd:0.030249402}});
  assert.equal(r.d,'2026-12-10'); assert.ok(Math.abs(r.JPY-0.20504)<1e-4); assert.ok(Math.abs(r.USD-33.0585)<1e-3);
  assert.equal(C.fxFromTwd({date:'x',twd:{jpy:1,usd:1}}),null);
  assert.equal(C.fxFromTwd({date:'2026-12-10',twd:{jpy:0,usd:1}}),null);
  const cache={'2026-12-10':{d:'2026-12-10',JPY:0.2,USD:33},'2026-12-17':{d:'2026-12-17',JPY:0.25,USD:30}};
  assert.equal(C.fxPick(cache,'2026-12-18').d,'2026-12-17');
  assert.equal(C.fxPick(cache,'2026-12-12').d,'2026-12-10');
  assert.equal(C.fxPick(cache,'2026-12-01').d,'2026-12-10');
  assert.equal(C.fxPick({},'2026-12-01'),null);
  const d=C.empty(); d.members.a={ts:'1'}; d.members.b={ts:'2'};
  d.entries.x={ts:'1',date:'2026-12-10',amt:1000,cur:'JPY',payer:'a',mode:'eq',parts:{a:1,b:1}};
  d.entries.y={ts:'2',date:'2026-12-17',amt:1000,cur:'JPY',payer:'a',mode:'eq',parts:{a:1,b:1}};
  const b=C.balances(d,'TWD',e=>C.fxPick(cache,e.date));
  assert.equal(b.missing.length,0); assert.equal(Math.round(b.bal.a),100+125);
});
test('guess category from title, own pick wins',()=>{
  assert.equal(C.guessCat('宮古去唐吉軻德-計程車'),'move');
  assert.equal(C.guessCat('Parco city計程車'),'move');
  assert.equal(C.guessCat('鮭魚生魚片'),'food');
  assert.equal(C.guessCat('烤串'),'food');
  assert.equal(C.guessCat('唐吉軻德藥妝'),'shop');
  assert.equal(C.guessCat('美麗海水族館門票'),'fun');
  assert.equal(C.guessCat('莉雅給芳瑜'),'other');
  assert.equal(C.catOf({title:'計程車',cat:'shop'}),'shop');
  assert.equal(C.catOf({title:'計程車',cat:'bogus'}),'move');
});
test('settle all records repayments that zero balances, undo restores',()=>{
  const d=C.empty(); d.members.a={ts:'1'}; d.members.b={ts:'2'}; d.members.c={ts:'3'};
  d.entries.x={id:'x',ts:'1',amt:3000,cur:'JPY',payer:'a',mode:'eq',parts:{a:1,b:1,c:1}};
  d.entries.y={id:'y',ts:'2',amt:600,cur:'JPY',payer:'b',mode:'eq',parts:{b:1,c:1}};
  const pays=C.settle(C.balances(d,'JPY').bal,1);
  const list=C.settleEntries(pays,'JPY','2026-12-20T01:02:03.004Z','a','2026-12-20');
  assert.equal(list.length,pays.length);
  list.forEach(e=>{ d.entries[e.id]=e; assert.equal(e.stl,'2026-12-20T01:02:03.004Z'); });
  const after=C.balances(d,'JPY').bal; Object.values(after).forEach(v=>assert.ok(Math.abs(v)<1));
  assert.equal(C.settle(after,1).length,0);
  const bs=C.stlBatches(C.liveEntries(d)); assert.equal(bs.length,1); assert.equal(bs[0].list.length,pays.length);
  bs[0].list.forEach(e=>{ d.entries[e.id]=Object.assign({},e,{del:true,ts:'9'}); });
  assert.deepEqual(C.settle(C.balances(d,'JPY').bal,1),pays);
  assert.equal(C.stlBatches(C.liveEntries(d)).length,0);
});
test('guess knows shops seen on the trip',()=>{
  for (const t of ['保養品','3coin','Chiikawa','Thank you mart毛巾','Thank you mart娃包','鞋墊','唐吉軻德差額']) assert.equal(C.guessCat(t),'shop',t);
  for (const t of ['AW','A&W','布丁','烤肉1','石垣辣椒油']) assert.equal(C.guessCat(t),'food',t);
  assert.equal(C.guessCat('Parco city 計程車'),'move');
  assert.equal(C.guessCat('給嬿年'),'other');
});
