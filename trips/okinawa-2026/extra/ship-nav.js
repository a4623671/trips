/* 船上導航（MSC 榮耀號 Bellissima）
 * 位置依 MSC 官方甲板圖 BE_zh-CN.pdf 第 2 頁側面圖估算：f = 從船尾 0 到船頭 1 的比例。
 * 自成一體、不連網：ship.html 直接用；行程頁下載離線檔時，用 ShipNav.source 把整支程式包進去。
 */
(function factory(root){
'use strict';
var SHIP_LEN=316; /* 公尺 */
var DECKS=[19,18,16,15,14,13,12,11,10,9,8,7,6,5,4];
var DECK_INFO={19:'水上樂園、高空步道',18:'兒童俱樂部、天空酒廊',16:'運動區、保齡球、健身房、露天步道',15:'自助餐、露天泳池甲板、SPA 按摩池',14:'客房',13:'客房',12:'客房',11:'客房',10:'客房',9:'客房',8:'客房',7:'特色餐廳、賭場、付費熱療區',6:'劇院、星空長廊、主餐廳',5:'服務台、主餐廳',4:'上下船口、醫務室'};
var BANKS=[
 {id:'A',name:'船尾電梯',sub:'旁邊有樓梯',f:0.363,lo:4,hi:19,stairs:true},
 {id:'B',name:'船中電梯',sub:'只有電梯',f:0.45,lo:5,hi:15,stairs:false},
 {id:'C',name:'船頭電梯',sub:'旁邊有樓梯',f:0.727,lo:4,hi:19,stairs:true}
];
/* 每層能一路走通的區段（游艇俱樂部另成一段） */
var SEG={19:[[0.05,0.5],[0.72,0.9]],18:[[0.07,0.5],[0.72,0.9]],16:[[0.02,0.735],[0.74,0.9]],15:[[0.04,0.735],[0.74,0.91]],4:[[0.33,0.95]]};
/* 房號區段：[最小, 最大, 最小號的位置, 最大號的位置]（號碼越小越靠船頭） */
var Z=function(a,b,c,d){return [[a[0],a[1],.335,.03],[b[0],b[1],.44,.39],[c[0],c[1],.705,.465],[d[0],d[1],.9,.75]];};
var CABINS={
 14:Z([14118,14268],[14088,14123],[14020,14089],[14001,14029]),
 13:Z([13153,13370],[13121,13230],[13059,13158],[13001,13070]),
 12:Z([12159,12370],[12127,12206],[12063,12174],[12002,12070]),
 11:Z([11171,11408],[11139,11260],[11075,11188],[11001,11082]),
 10:Z([10163,10394],[10131,10226],[10075,10196],[10001,10092]),
 9:Z([9173,9298],[9141,9190],[9079,9158],[9003,9090]),
 8:Z([8172,8239],[8128,8171],[8071,8127],[8001,8070]),
 15:[[15001,15039,.9,.75]],16:[[16001,16026,.89,.76]],18:[[18001,18019,.87,.77]],5:[[5001,5115,.68,.47]]
};
CABINS[12].push([12001,12008,.9,.88]);CABINS[9].push([9001,9002,.9,.89]);
/* 地點：中文、英文（船上指標）、樓層、位置、圖示、搜尋別名 */
var P=[
 ['buffet','自助餐廳','Marketplace Buffet',15,.183,'🍽','自助餐 吃飯 早餐 午餐 宵夜','15 樓船尾段，船尾那頭還有親子區'],
 ['buffetkids','自助餐親子區','Marketplace Family & Kids',15,.096,'🍽','自助餐 小孩'],
 ['mbar','自助餐酒吧','Marketplace Bar',15,.259,'🍹','酒吧'],
 ['icecream','冰淇淋吧','Atmosphere Ice Cream Bar',15,.397,'🍦','冰淇淋 甜點'],
 ['barsouth','泳池酒吧（南）','Atmosphere Bar South',15,.427,'🍹','酒吧 泳池'],
 ['pool','主泳池','Atmosphere Pool',15,.476,'🏊','泳池 游泳 戶外 甲板','15 樓戶外甲板，船中段'],
 ['pooldeck','戶外躺椅（泳池甲板）','Pool Deck · Sun Loungers',15,.515,'🏖','躺椅 戶外 露天 曬太陽 甲板 泳池甲板 日光浴','15 樓船中段泳池四周的露天甲板，cruisemapper 寫這區約有 851 張躺椅／甲板椅'],
 ['screen','露天大電視','Atmosphere Pool LED Screen',15,.575,'📺','大電視 大螢幕 電視 螢幕 LED 露天 電影 泳池','15 樓船中段泳池區的大型 LED 螢幕（cruisedeckplans 的泳池介紹有寫）。螢幕在泳池哪一頭查不到，圖上位置是估的，到泳池甲板抬頭就看得到'],
 ['dance','露天舞池','Dancing Floor',15,.542,'💃','派對 舞池 白色派對'],
 ['barnorth','泳池酒吧（北）','Atmosphere Bar North',15,.575,'🍹','酒吧 泳池'],
 ['gcbar','大峽谷酒吧','Grand Canyon Bar',15,.63,'🍹','酒吧'],
 ['gcpool','大峽谷泳池','Grand Canyon Pool',15,.665,'🏊','泳池 游泳 室內 屋頂'],
 ['spa','SPA 按摩池（免費）','Grand Canyon Pool · Whirlpools',15,.665,'🛁','spa 按摩池 熱水池 按摩浴池 jacuzzi 免費','15 樓船頭段大峽谷泳池區，可開合玻璃屋頂，有大型按摩池，16 樓上層還有 2 個。免費；部分資料寫限成人，以現場告示為準'],
 ['loungein','室內躺椅（大峽谷日光浴區）','Grand Canyon Solarium · Loungers',15,.632,'🛋','室內躺椅 躺椅 室內 屋頂 日光浴 大峽谷 solarium','15 樓船頭段大峽谷泳池旁，可開合玻璃屋頂下，cruisemapper 寫約有 140 張座椅／躺椅，部分資料寫限成人。這區有的網站寫室內、有的寫戶外，以現場為準；16 樓上層也有躺椅'],
 ['hpool','船尾泳池','Horizon Pool',16,.03,'🏊','泳池 游泳 戶外'],
 ['hamphi','船尾露天劇場','Horizon Amphitheatre',16,.059,'🎵','露天 表演 躺椅 戶外躺椅 日光甲板','16–18 樓船尾階梯式露天區，cruisemapper 寫約有 140 張躺椅／甲板椅'],
 ['sportsbar','運動酒吧','Sports Bar',16,.141,'🍺','酒吧 運動'],
 ['sportplex','運動中心','Sportplex',16,.18,'🏀','運動 籃球 號碼牌','如果下船有發號碼牌，依公告在這裡領'],
 ['bowling','保齡球','Bowling',16,.188,'🎳','保齡球 遊戲'],
 ['tvgames','電視遊樂器區','TV Games',16,.208,'🎮','遊戲 電玩'],
 ['f1','F1 模擬賽車','MSC Formula Racer',16,.235,'🏎','賽車 遊戲'],
 ['vrmaze','VR 迷宮','VR Maze',16,.26,'🥽','VR 遊戲'],
 ['xd','XD 互動電影院','Interactive XD Cinema',16,.283,'🎬','電影 4D'],
 ['arcade','電玩遊樂場','Virtual Games Arcade',16,.313,'🕹','電玩 遊戲'],
 ['gym','健身房','MSC Gym by Technogym',16,.406,'🏋️','健身 運動'],
 ['track','慢跑步道','Power Walking Track',16,.452,'🏃','跑步 散步 戶外','16 樓繞一圈，cruisemapper 寫一圈約 328 公尺'],
 ['solarium16','大峽谷日光浴區上層','Grand Canyon Solarium · Upper',16,.68,'☀️','日光浴 躺椅 室內躺椅 大峽谷','15 樓大峽谷日光浴區的上層，有躺椅和 2 個按摩池'],
 ['sundeck','船尾日光甲板（戶外躺椅）','Sun Deck',18,.088,'☀️','甲板 戶外 躺椅 戶外躺椅 露天'],
 ['hbar','地平線酒吧','Horizon Bar',18,.141,'🍹','酒吧'],
 ['attic','閣樓俱樂部','Attic Club',18,.16,'🪩','夜店 跳舞'],
 ['teen','青少年俱樂部','Young / Teen Club',18,.208,'🧒','小孩 青少年'],
 ['doremi','Doremi 工作室','Doremi Studio',18,.233,'🧒','小孩'],
 ['junior','兒童俱樂部（樂高）','Junior / Mini Club LEGO',18,.263,'🧒','小孩 樂高'],
 ['baby','嬰幼兒俱樂部','Baby Club Chicco',18,.297,'👶','嬰兒 小孩'],
 ['doremilab','Doremi 實驗室','Doremi Lab',18,.32,'🧒','小孩'],
 ['sky','天空酒廊','Sky Lounge',18,.414,'🍸','酒吧 夜景'],
 ['himalaya','喜馬拉雅高空步道','Himalayan Bridge',19,.11,'🧗','高空 步道 刺激'],
 ['aqua','亞利桑那水上樂園','Arizona Aquapark',19,.147,'🛝','水上樂園 滑水道 小孩'],
 ['azbar','亞利桑那酒吧','Arizona Bar',19,.164,'🍹','酒吧'],
 ['top19','Top 19 成人日光浴區','Top 19 Exclusive Solarium',19,.426,'☀️','日光浴 成人 付費 躺椅 戶外躺椅'],
 ['carousel','旋轉木馬酒廊','Carousel Lounge',7,.035,'🎠','表演 酒廊'],
 ['casino','皇家賭場','Imperial Casino',7,.199,'🎰','賭場'],
 ['gallery','藝廊','The Gallery',7,.396,'🖼','藝術'],
 ['champagne','香檳吧','Champagne Bar',7,.424,'🥂','酒吧'],
 ['teppan','Kaito 鐵板燒','Kaito Teppanyaki',7,.474,'🍳','餐廳 日式 付費'],
 ['butcher','Butcher\'s Cut 牛排館','Butcher\'s Cut',7,.506,'🥩','牛排 餐廳 付費'],
 ['sushi','Kaito 壽司吧','Kaito Sushi Bar',7,.535,'🍣','壽司 餐廳 付費'],
 ['masters','Masters of the Sea 酒吧','Masters of the Sea',7,.647,'🍺','酒吧 啤酒'],
 ['tvstudio','電視攝影棚酒吧','TV Studio & Bar',7,.677,'📺','酒吧 表演'],
 ['thermal','熱療區（付費）','MSC Aurea Spa · Thermal Area',7,.82,'♨️','熱療 三溫暖 蒸氣 水療 按摩 付費 預約 aurea spa','7 樓船頭的 Aurea Spa 裡，要付費買通行證；按摩預約也在這個櫃台'],
 ['lighthouse','燈塔主餐廳','Lighthouse Restaurant',6,.049,'🍴','主餐廳 晚餐'],
 ['ciliegio','Il Ciliegio 主餐廳','Il Ciliegio',6,.163,'🍴','主餐廳 晚餐'],
 ['cerisier','Le Cerisier 主餐廳','Le Cerisier',6,.21,'🍴','主餐廳 晚餐'],
 ['emotions','沉浸式藝廊','Emotions - Immersive Gallery',6,.281,'✨','藝廊'],
 ['iris','Iris 藝廊','Iris Galerie',6,.39,'🖼','藝術'],
 ['photo','照片館','Photo Gallery',6,.406,'📷','照片 拍照'],
 ['edge','Edge 調酒吧','Edge - Cocktail Bar',6,.428,'🍸','酒吧 調酒'],
 ['luxury','精品區','Luxury Plaza',6,.474,'🛍','購物 免稅'],
 ['plaza','中庭廣場','Plaza Bellissima',6,.505,'🛍','購物 中庭'],
 ['excursion','岸上觀光櫃台','MSC Excursions',6,.535,'🗺','岸上觀光 行程 櫃台','6 樓這裡和 5 樓服務台旁都有'],
 ['galleria','星空長廊','Galleria Bellissima',6,.565,'🌌','LED 長廊 購物 天幕','6、7 樓都能走，頭頂是 LED 天幕'],
 ['jp','Jean-Philippe 巧克力咖啡館','Jean-Philippe Chocolat & Café',6,.596,'☕','咖啡 甜點 巧克力'],
 ['watches','名錶珠寶','Fine Watches & Jewellery',6,.63,'💍','購物'],
 ['hola','Hola! 西班牙小酒館','Hola! Tapas Bar',6,.656,'🥘','餐廳 西班牙'],
 ['bbar','榮耀號酒廊','Bellissima Bar & Lounge',6,.682,'🍸','酒吧'],
 ['theatre','倫敦劇院','London Theatre',6,.838,'🎭','劇院 表演 秀','船頭，5、6 樓都有入口'],
 ['posidonia','Posidonia 主餐廳','Posidonia Restaurant',5,.255,'🍴','主餐廳 晚餐'],
 ['reception','服務台','Infinity Reception · Guest Service',5,.399,'🛎','服務台 詢問 reception 櫃台','有問題、換錢、下船資訊都問這裡'],
 ['excursion5','岸上觀光櫃台（5 樓）','MSC Excursions',5,.428,'🗺','岸上觀光 行程 櫃台'],
 ['business','商務中心','Business Centre',5,.488,'💻','電腦'],
 ['gangway','上下船口','Exit / Entrance',4,.39,'🚪','下船 上船 出口 登船','實際開哪個門依港口和廣播，跟著工作人員指示走'],
 ['gangway2','上下船口（船頭側）','Exit / Entrance',4,.70,'🚪','下船 上船 出口 登船','實際開哪個門依港口和廣播'],
 ['tender','接駁小艇登艇處','Tender Access',4,.6,'🚤','接駁 小艇'],
 ['medical','醫務室','Medical Centre',4,.92,'🩺','醫生 生病 暈船 醫務'],
 ['ycpool','游艇俱樂部泳池','MSC Yacht Club Pool',19,.837,'🏊','游艇俱樂部','游艇俱樂部專屬區'],
 ['ycrest','游艇俱樂部餐廳','MSC Yacht Club Restaurant',18,.844,'🍴','游艇俱樂部','游艇俱樂部專屬區'],
 ['topsail','Top Sail 酒廊','Top Sail Lounge',16,.857,'🍸','游艇俱樂部','游艇俱樂部專屬區']
].map(function(a){return {id:a[0],zh:a[1],en:a[2],d:a[3],f:a[4],ic:a[5],kw:a[6]||'',note:a[7]||''};});
var BYID={};P.forEach(function(p){BYID[p.id]=p;});
var QUICK=['room','buffet','theatre','gangway','pool','reception','spa'];
var QLAB={room:'回房間',buffet:'自助餐',theatre:'劇院',gangway:'上下船',pool:'泳池',reception:'服務台',spa:'SPA'};

/* ---------- 工具 ---------- */
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function zone(f){return f<0.34?'船尾段':(f<0.62?'船中段':'船頭段');}
function store(k,v){try{if(v===undefined)return localStorage.getItem('shipnav_'+k);if(v===null)localStorage.removeItem('shipnav_'+k);else localStorage.setItem('shipnav_'+k,v);}catch(e){return null;}}
function cabinDeck(n){return n>=10000?Math.floor(n/1000):Math.floor(n/1000);}
function cabin(num){
 var n=parseInt(String(num).replace(/\D/g,''),10);if(!n||n<4000||n>19999)return null;
 var d=cabinDeck(n),z=CABINS[d];if(!z)return null;
 var hits=z.filter(function(r){return n>=r[0]&&n<=r[1];});
 if(!hits.length)return {d:d,f:0.5,guess:true,n:n};
 var f=hits.reduce(function(s,r){var t=r[1]===r[0]?0:(n-r[0])/(r[1]-r[0]);return s+r[2]+(r[3]-r[2])*t;},0)/hits.length;
 return {d:d,f:f,n:n};
}
function nearBank(f){var b=BANKS.slice().sort(function(x,y){return Math.abs(x.f-f)-Math.abs(y.f-f);})[0];return Math.abs(b.f-f)<0.05?b:null;}
function placeOf(key){
 if(!key)return null;
 if(key==='room'){var r=store('room')||'11206';var c=cabin(r);if(!c)return null;return roomPlace(c,'我們房間 '+c.n,true);}
 if(/^c\d+$/.test(key)){var c2=cabin(key.slice(1));return c2?roomPlace(c2,'房間 '+c2.n,false):null;}
 return BYID[key]||null;
}
function roomPlace(c,zh,ours){
 var b=nearBank(c.f);
 return {id:ours?'room':'c'+c.n,zh:zh,en:'Cabin '+c.n,d:c.d,f:c.f,ic:'🛏',room:true,guess:!!c.guess,
  note:c.guess?'官方圖上找不到這個房號，先用船中段計算':'出電梯後看走廊口的房號指示牌（寫著號碼範圍和箭頭），照箭頭找 '+c.n};
}
function where(p){return p.d+' 樓・'+(p.room&&!p.guess?(nearBank(p.f)?nearBank(p.f).name+'附近':zone(p.f)):zone(p.f));}

/* ---------- 路線 ---------- */
function segOf(d,f){var s=SEG[d]||[[0.02,0.93]];for(var i=0;i<s.length;i++)if(f>=s[i][0]-0.012&&f<=s[i][1]+0.012)return i;
 var best=0,bd=9;s.forEach(function(r,i){var dd=Math.min(Math.abs(f-r[0]),Math.abs(f-r[1]));if(dd<bd){bd=dd;best=i;}});return best;}
function reaches(b,d,f){return d>=b.lo&&d<=b.hi&&segOf(d,f)===segOf(d,b.f);}
function meters(df){return Math.max(5,Math.round(Math.abs(df)*SHIP_LEN/5)*5);}
function minutes(m){return Math.max(1,Math.round(m/70));}
function landmarks(d,a,b,skip){
 var lo=Math.min(a,b)+0.025,hi=Math.max(a,b)-0.025;
 var list=P.filter(function(p){return p.d===d&&p.f>lo&&p.f<hi&&!skip[p.id]&&!/^yc|topsail|gangway2|excursion5/.test(p.id);});
 list.sort(function(x,y){return b>a?x.f-y.f:y.f-x.f;});
 if(list.length<=3)return list;
 return [list[0],list[Math.floor(list.length/2)],list[list.length-1]];
}
function walkSteps(d,a,b,goal,first){
 var out=[],dir=b>a?'船頭':'船尾',m=meters(b-a);
 if(m<=12){return out;}
 var lm=landmarks(d,a,b,goal&&goal.id?(function(){var o={};o[goal.id]=1;return o;})():{});
 var head='往'+dir+'方向走（指標 '+(b>a?'FORWARD':'AFT')+'）';
 if(!lm.length){
  if(m>70)out.push({d:d,f:(a+b)/2,t:(first?head:'繼續往'+dir+'走')+'，沿著走廊約 '+m+' 公尺',s:d>=8&&d<=14?'這層兩側都是客房，走中間的長走廊':''});
  else if(first)out.push({d:d,f:a+(b-a)*0.5,t:head+'，約 '+m+' 公尺',s:''});
  return out;
 }
 lm.forEach(function(p,i){
  out.push({d:d,f:p.f,t:(i===0&&first?head+'，經過':'繼續往'+dir+'，經過')+'「'+p.zh+'」',s:p.en,ic:p.ic});
 });
 return out;
}
function plan(from,to,pref){
 var steps=[];
 steps.push({d:from.d,f:from.f,t:'從「'+from.zh+'」出發',s:where(from)+(from.room?'':'（'+from.en+'）'),ic:'●',kind:'start'});
 if(from.d===to.d&&segOf(from.d,from.f)===segOf(to.d,to.f)){
  steps=steps.concat(walkSteps(from.d,from.f,to.f,to,true));
 }else{
  var cands=BANKS.filter(function(b){return (pref!=='stairs'||b.stairs)&&reaches(b,from.d,from.f)&&reaches(b,to.d,to.f);});
  if(cands.length){
   /* 總步行最短；一樣短時，少走客房走廊、到了目的樓層少走一點 */
   var cost=function(b){var a=Math.abs(from.f-b.f),c=Math.abs(to.f-b.f);return a+c+((from.d>=8&&from.d<=14)?a*0.3:0)+((to.d>=8&&to.d<=14)?c*0.3:0)+c*0.01;};
   cands.sort(function(x,y){return cost(x)-cost(y);});
   ride(steps,from,to,cands[0],pref,true);
  }else{
   /* 沒有一部電梯兩邊都到：先到 15 樓轉 */
   var mid={d:15,f:0.5,zh:'15 樓',en:''};
   var b1=BANKS.filter(function(b){return reaches(b,from.d,from.f)&&reaches(b,15,b.f);}).sort(function(x,y){return Math.abs(from.f-x.f)-Math.abs(from.f-y.f);})[0]||BANKS[0];
   var b2=BANKS.filter(function(b){return b!==b1&&reaches(b,to.d,to.f)&&reaches(b,15,b.f);}).sort(function(x,y){return Math.abs(to.f-x.f)-Math.abs(to.f-y.f);})[0]||BANKS[2];
   ride(steps,from,{d:15,f:b2.f,zh:b2.name,en:''},b1,pref,true,true);
   steps=steps.concat(walkSteps(15,b1.f,b2.f,null,false));
   ride(steps,{d:15,f:b2.f},to,b2,pref,false);
  }
 }
 var last=steps[steps.length-1];
 steps.push({d:to.d,f:to.f,t:'抵達「'+to.zh+'」',s:where(to)+(to.note?'。'+to.note:''),ic:'🏁',kind:'end'});
 return steps;
}
function ride(steps,from,to,b,pref,firstWalk,transfer){
 var walk=walkSteps(from.d,from.f,b.f,null,firstWalk);
 steps.push.apply(steps,walk);
 var up=to.d>from.d,n=Math.abs(to.d-from.d),useStairs=b.stairs&&(pref==='stairs'||n<=1);
 steps.push({d:from.d,f:b.f,t:'到「'+b.name+'」'+(useStairs?'旁的樓梯':'電梯廳'),s:useStairs?(n>1?'爬 '+n+' 層，累了可以改搭旁邊的電梯':''):b.sub+(n<=2&&b.stairs?'，只差 '+n+' 層也可以走樓梯':''),ic:useStairs?'🚶':'🛗',kind:'bank'});
 var skip17=(from.d<17&&to.d>17)||(from.d>17&&to.d<17);
 steps.push({d:to.d,f:b.f,t:(useStairs?'走樓梯':'搭電梯')+(up?'上':'下')+'到 '+to.d+' 樓（'+(up?'往上 ':'往下 ')+(n-(skip17?1:0))+' 層）',
  s:(transfer?'在 15 樓換另一組電梯':to.d+' 樓是'+DECK_INFO[to.d])+(skip17?'。這艘船沒有 17 樓，電梯按鈕 16 的上面就是 18':''),ic:up?'⬆️':'⬇️',kind:'ride'});
 if(transfer)return;
 var after=walkSteps(to.d,b.f,to.f,to,false);
 var exitHead=(useStairs?'出樓梯間往':'出電梯往')+(to.f>b.f?'船頭':'船尾')+'走（指標 '+(to.f>b.f?'FORWARD':'AFT')+'）';
 if(after.length){var m0=after[0].t.match(/經過(.*)$/);after[0].t=exitHead+(m0?'，經過'+m0[1]:after[0].t.replace(/^[^，]*/,''));}
 else if(meters(to.f-b.f)>12){after.push({d:to.d,f:(b.f+to.f)/2,t:(useStairs?'出樓梯間往':'出電梯往')+(to.f>b.f?'船頭':'船尾')+'走約 '+meters(to.f-b.f)+' 公尺',s:''});}
 steps.push.apply(steps,after);
}

/* ---------- 側面圖 ---------- */
var W=1240,H=428,X0=14,XW=1210,Y0=70,ROW=22,DW=34;
function X(f){return X0+f*XW;}
function Y(d){var i=DECKS.indexOf(d);return Y0+i*ROW+ROW/2;}
function T(d){return Y(d)-ROW/2;}function B(d){return Y(d)+ROW/2;}
/* 船形照 MSC 官方甲板圖側面：船尾階梯式甲板、船尾段頂上的大煙囪罩、船中段只到 16 樓、船頭段游艇俱樂部高到 19 樓、斜的船頭 */
function P2(f,y){return X(f).toFixed(1)+' '+y.toFixed(1);}
function hullPath(){
 return 'M'+P2(.016,B(4))+' Q'+P2(0,B(4))+' '+P2(0,B(4)-9)+' L'+P2(0,T(7))+' L'+P2(.01,T(7))+' L'+P2(.01,B(15))+' L'+P2(.004,B(15))+' L'+P2(.004,T(16))
  +' L'+P2(.074,T(16))+' L'+P2(.074,T(18))+' L'+P2(.093,T(18))+' L'+P2(.093,T(19))
  +' L'+P2(.444,T(19))+' Q'+P2(.464,T(19))+' '+P2(.464,Y(18))+' L'+P2(.464,B(18))
  +' L'+P2(.703,B(18))+' L'+P2(.703,T(19))+' L'+P2(.85,T(19))
  +' L'+P2(.916,T(7))+' L'+P2(.995,T(7)-7)
  +' C'+P2(.99,Y(6))+' '+P2(.975,Y(5))+' '+P2(.958,B(4))+' Z';
}
function slantX(y){var y0=T(19),y1=T(7);return .85+(.916-.85)*(y-y0)/(y1-y0);}
/* 露天甲板（依官方甲板圖與 cruisemapper、cruisecritic 的甲板說明；位置是估的） */
var OPEN=[[19,.093,.444],[19,.72,.85],[18,.074,.115],[16,.004,.074],[16,.464,.615],[15,.415,.615]];
/* 大峽谷泳池區：可開合玻璃屋頂 */
var ROOF=[[15,.615,.703],[16,.615,.703]];
/* 有牆的公共區窗帶：[樓層, 起, 迄, 高] */
var WIN=[[7,.02,.94,5],[6,.02,.935,5],[5,.02,.93,4],[15,.04,.41],[15,.62,.70,3],[16,.08,.44],[16,.70,.85],[18,.12,.444],[18,.70,.85]];
var POOLS=[[15,.455,.525],[15,.645,.69],[16,.012,.05],[19,.128,.172],[19,.812,.845]];
function svgBase(){
 var s='',r=ROW,wy=B(4)-5,t=T(19);
 s+='<defs><clipPath id="snhullclip"><path d="'+hullPath()+'"/></clipPath>'
  +'<linearGradient id="sndome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b4668"/><stop offset="1" stop-color="#132a45"/></linearGradient>'
  +'<linearGradient id="snsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e7f3f7"/><stop offset="1" stop-color="#d3e8f0"/></linearGradient>'
  +'<pattern id="snbal" width="12" height="'+r+'" patternUnits="userSpaceOnUse"><rect width="12" height="'+r+'" fill="#eef2f5"/><rect y="'+(r-8)+'" width="12" height="8" fill="#dfe7ee"/><line x1="0" x2="0" y1="'+(r-8)+'" y2="'+r+'" stroke="#c9d4de" stroke-width="1"/><line x1="0" x2="12" y1="'+(r-8)+'" y2="'+(r-8)+'" stroke="#b9c7d3" stroke-width=".8"/><rect x="2" y="3" width="8" height="'+(r-13)+'" rx="1" fill="#dbe4ec"/></pattern>'
  +'<pattern id="snwin" width="10" height="6" patternUnits="userSpaceOnUse"><rect x="1" width="7.5" height="6" rx="1.2" fill="#7f9bb3"/></pattern>'
  +'</defs>';
 s+='<rect class="sn-sea" x="0" y="'+wy+'" width="'+W+'" height="'+(H-wy)+'"/>';
 var wv='M0 '+(wy+12);for(var wx=0;wx<W;wx+=40)wv+=' q10 -6 20 0 t20 0';s+='<path class="sn-wave" d="'+wv+'"/>';
 /* 船尾：喜馬拉雅高空步道（兩根支架、中間吊橋） */
 s+='<path class="sn-deco" d="M'+P2(.1,t)+' L'+P2(.104,t-1.7*r)+' M'+P2(.132,t)+' L'+P2(.128,t-1.7*r)+' M'+P2(.098,t-1.7*r)+' L'+P2(.134,t-1.7*r)+'"/>';
 s+='<path class="sn-deco thin" d="M'+P2(.104,t-1.55*r)+' Q'+P2(.116,t-1.05*r)+' '+P2(.128,t-1.55*r)+'"/>';
 /* 船頭雷達桅 */
 s+='<path class="sn-deco" d="M'+P2(.758,t)+' L'+P2(.768,t-1.9*r)+' M'+P2(.756,t-1.35*r)+' L'+P2(.786,t-1.35*r)+'"/><circle class="sn-radar" cx="'+X(.768)+'" cy="'+(t-1.9*r)+'" r="3"/>';
 /* 水上樂園滑水道 */
 s+='<path class="sn-slide s1" d="M'+P2(.15,t)+' C'+P2(.16,t-.9*r)+' '+P2(.2,t-.2*r)+' '+P2(.215,t-.8*r)+' S'+P2(.24,t-1.1*r)+' '+P2(.25,t-.5*r)+'"/>';
 s+='<path class="sn-slide s2" d="M'+P2(.17,t)+' C'+P2(.18,t-1.4*r)+' '+P2(.225,t-.3*r)+' '+P2(.25,t-1.3*r)+'"/>';
 s+='<path class="sn-slide s3" d="M'+P2(.19,t)+' C'+P2(.2,t-.6*r)+' '+P2(.22,t-1.5*r)+' '+P2(.236,t-1.6*r)+'"/>';
 /* 煙囪罩：深藍圓頂、格線、後半段排氣管、金色羅盤標誌 */
 [.258,.27,.282,.294,.306].forEach(function(f,i){s+='<line class="sn-stack" x1="'+X(f)+'" y1="'+(t-1.8*r)+'" x2="'+(X(f)-5)+'" y2="'+(t-(2.55+(i%2)*.2)*r)+'"/>';});
 var dome='M'+P2(.236,t)+' C'+P2(.238,t-1.3*r)+' '+P2(.25,t-2.2*r)+' '+P2(.3,t-2.3*r)+' C'+P2(.37,t-2.35*r)+' '+P2(.41,t-1.3*r)+' '+P2(.418,t)+' Z';
 s+='<path class="sn-dome" d="'+dome+'"/>';
 s+='<clipPath id="sndomeclip"><path d="'+dome+'"/></clipPath><g clip-path="url(#sndomeclip)">';
 for(var k=0;k<5;k++)s+='<line class="sn-domeline" x1="'+X(.23)+'" x2="'+X(.43)+'" y1="'+(t-6-k*9)+'" y2="'+(t-6-k*9)+'"/>';
 for(var g=.25;g<.42;g+=.018)s+='<line class="sn-domeline" x1="'+X(g)+'" x2="'+X(g)+'" y1="'+(t-3*r)+'" y2="'+t+'"/>';
 s+='</g><g class="sn-logo" transform="translate('+X(.33).toFixed(1)+','+(t-1.15*r).toFixed(1)+')"><circle r="9"/><path d="M0 -7 L2 -2 L7 0 L2 2 L0 7 L-2 2 L-7 0 L-2 -2 Z"/></g>';
 /* 大峽谷可開合玻璃屋頂 */
 s+='<path class="sn-roof" d="M'+P2(.6,T(16))+' C'+P2(.61,T(16)-.55*r)+' '+P2(.69,T(16)-.6*r)+' '+P2(.703,T(16)-.45*r)+' L'+P2(.703,T(16))+' Z"/>';
 [.62,.64,.66,.68].forEach(function(f){s+='<line class="sn-rooframe" x1="'+X(f)+'" x2="'+X(f)+'" y1="'+(T(16)-.5*r)+'" y2="'+T(16)+'"/>';});
 /* 船身 */
 s+='<path class="sn-hull" d="'+hullPath()+'"/>';
 s+='<g clip-path="url(#snhullclip)">';
 /* 8–14 樓客房陽台 */
 s+='<rect x="0" y="'+T(14)+'" width="'+W+'" height="'+(B(8)-T(14))+'" fill="url(#snbal)"/>';
 /* 游艇俱樂部（官方圖的金色區） */
 s+='<polygon class="sn-yc" points="'+X(.772)+','+T(19)+' '+X(.85)+','+T(19)+' '+X(slantX(B(13)))+','+B(13)+' '+X(.772)+','+B(13)+'"/>';
 /* 船頭斜面的玻璃帶 */
 s+='<path class="sn-glass" d="M'+P2(.85,T(19))+' L'+P2(slantX(B(8)),B(8))+' L'+P2(slantX(B(8))-.008,B(8))+' L'+P2(.842,T(19))+' Z"/>';
 /* 露天甲板：天空色、木甲板、欄杆 */
 OPEN.forEach(function(o){var x1=X(o[1]),x2=X(o[2]),top=T(o[0]),bot=B(o[0]);
  s+='<rect class="sn-open" x="'+x1+'" y="'+top+'" width="'+(x2-x1)+'" height="'+ROW+'"/>';
  var rl='M'+x1+' '+(bot-6.5)+' H'+x2;for(var px=x1+4;px<x2;px+=9)rl+=' M'+px.toFixed(1)+' '+(bot-6.5)+' V'+(bot-2);
  s+='<path class="sn-rail" d="'+rl+'"/><rect class="sn-wood" x="'+x1+'" y="'+(bot-2.5)+'" width="'+(x2-x1)+'" height="2.5"/>';
 });
 ROOF.forEach(function(o){var x1=X(o[1]),x2=X(o[2]);s+='<rect class="sn-open roof" x="'+x1+'" y="'+T(o[0])+'" width="'+(x2-x1)+'" height="'+ROW+'"/><rect class="sn-wood" x="'+x1+'" y="'+(B(o[0])-2.5)+'" width="'+(x2-x1)+'" height="2.5"/>';});
 POOLS.forEach(function(o){s+='<rect class="sn-pool" x="'+X(o[1])+'" y="'+(B(o[0])-8)+'" width="'+(X(o[2])-X(o[1]))+'" height="6" rx="3"/>';});
 /* 救生艇（裝飾） */
 for(var lb=.47;lb<.71;lb+=.034){var bx=X(lb),bw=XW*.026;s+='<path class="sn-davit" d="M'+(bx+3).toFixed(1)+' '+(B(8)-5)+' L'+(bx+5).toFixed(1)+' '+(B(8)-13)+' M'+(bx+bw-3).toFixed(1)+' '+(B(8)-5)+' L'+(bx+bw-5).toFixed(1)+' '+(B(8)-13)+'"/><rect class="sn-boat" x="'+bx.toFixed(1)+'" y="'+(B(8)-6)+'" width="'+bw.toFixed(1)+'" height="8" rx="4"/><line class="sn-boatline" x1="'+(bx+3).toFixed(1)+'" x2="'+(bx+bw-3).toFixed(1)+'" y1="'+(B(8)-3)+'" y2="'+(B(8)-3)+'"/>';}
 /* 公共區窗帶（4–7 樓、15–18 樓有牆的地方），貼在每層上緣，不擋圖示 */
 WIN.forEach(function(w){s+='<rect class="sn-win" x="'+X(w[1]).toFixed(1)+'" y="'+(T(w[0])+3)+'" width="'+(X(w[2])-X(w[1])).toFixed(1)+'" height="'+(w[3]||4)+'" rx="2"/>';});
 /* 舷窗（4 樓）和船錨 */
 for(var ph=.06;ph<.93;ph+=.016)s+='<circle class="sn-port" cx="'+X(ph).toFixed(1)+'" cy="'+(B(4)-10)+'" r="1.6"/>';
 s+='<g class="sn-anchor" transform="translate('+X(.962).toFixed(1)+','+(Y(6)-1)+')"><circle r="4.2"/><path d="M0 -2 V3 M-2.4 1.5 Q0 4 2.4 1.5"/></g>';
 DECKS.forEach(function(d){
  s+='<g class="sn-deck" data-d="'+d+'"><rect class="sn-band" x="0" y="'+T(d)+'" width="'+W+'" height="'+ROW+'"/>'
   +(d!==4?'<line x1="0" x2="'+W+'" y1="'+B(d)+'" y2="'+B(d)+'"/>':'')+'</g>';
 });
 /* 吃水線 */
 s+='<rect class="sn-boot" x="0" y="'+(B(4)-6)+'" width="'+W+'" height="6"/>';
 s+='</g><path class="sn-hullline" d="'+hullPath()+'"/>';
 /* 船中段：16 樓頂上是天空。擋風玻璃欄杆、泳池區大螢幕（位置估的）、一行說明 */
 var gx1=X(.464),gx2=X(.6),gt=T(16);
 s+='<rect class="sn-glassrail" x="'+gx1.toFixed(1)+'" y="'+(gt-7)+'" width="'+(gx2-gx1).toFixed(1)+'" height="7"/>';
 var gr='M'+gx1.toFixed(1)+' '+(gt-7)+' H'+gx2.toFixed(1);for(var gp=gx1+6;gp<gx2;gp+=14)gr+=' M'+gp.toFixed(1)+' '+(gt-7)+' V'+gt;
 s+='<path class="sn-rail" d="'+gr+'"/>';
 var sx1=X(.553),sx2=X(.597),sy1=gt-1.75*ROW,sy2=gt-.55*ROW;
 s+='<g class="sn-screen"><path class="leg" d="M'+(sx1+6).toFixed(1)+' '+sy2+' V'+gt+' M'+(sx2-6).toFixed(1)+' '+sy2+' V'+gt+'"/><rect class="fr" x="'+sx1.toFixed(1)+'" y="'+sy1+'" width="'+(sx2-sx1).toFixed(1)+'" height="'+(sy2-sy1)+'" rx="2.5"/><rect class="sc" x="'+(sx1+2.5).toFixed(1)+'" y="'+(sy1+2.5)+'" width="'+(sx2-sx1-5).toFixed(1)+'" height="'+(sy2-sy1-5)+'" rx="1.5"/><path class="gl" d="M'+(sx1+6).toFixed(1)+' '+(sy2-4)+' L'+(sx1+18).toFixed(1)+' '+(sy1+4)+'"/></g>';
 s+='<text class="sn-skynote" x="'+X(.505).toFixed(1)+'" y="'+(T(19)+4)+'">頭頂是天空（露天）</text>';
 /* 船名 */
 s+='<text class="sn-name" x="'+X(.912).toFixed(1)+'" y="'+(Y(5)+4)+'">MSC BELLISSIMA</text>';
 /* 圖例 */
 s+='<g class="sn-leg" transform="translate('+X(.81).toFixed(1)+',16)"><rect class="sn-open" width="16" height="11" rx="2"/><rect class="sn-wood" y="9" width="16" height="2"/><text x="22" y="10">露天甲板</text>'
  +'<path class="sn-roof" transform="translate(0,20)" d="M0 11 C2 2 14 2 16 6 L16 11 Z"/><text x="22" y="30">可開合屋頂</text></g>';
 BANKS.forEach(function(b){var top=T(b.hi),bot=B(b.lo);
  var ly=b.id==='B'?bot+15:top-6;
  s+='<g class="sn-bank"><rect x="'+(X(b.f)-7)+'" y="'+top+'" width="14" height="'+(bot-top)+'" rx="3"/><text x="'+X(b.f)+'" y="'+ly+'">'+(b.id==='A'?'船尾電梯':b.id==='B'?'船中電梯':'船頭電梯')+'</text></g>';
 });
 s+=iconLayer();
 return s;
}
/* 樓層數字（固定在左邊，不跟著左右滑） */
function deckSvg(){
 var s='';DECKS.forEach(function(d){s+='<g class="sn-deck" data-d="'+d+'"><text class="sn-dn" x="'+(DW-6)+'" y="'+(Y(d)+5)+'">'+d+'</text></g>';});
 return s;
}
/* 設施小圖示：常去的做成有名字的大圓章，其他的小圖示，擠在一起的會略過 */
var BIG={buffet:'自助餐',pool:'泳池',theatre:'劇院',reception:'服務台',gangway:'上下船',spa:'SPA',thermal:'熱療',pooldeck:'戶外躺椅',screen:'大電視',loungein:'室內躺椅',aqua:'水上樂園',galleria:'星空長廊',casino:'賭場'};
var LSIDE={reception:'r'};
function labelDeck(d){return d===4?0:DECKS[DECKS.indexOf(d)-1];}
function iconLayer(){
 var occ={},s='';
 function hit(d,a,b){return (occ[d]||[]).some(function(o){return a<o[1]&&b>o[0];});}
 function take(d,a,b){(occ[d]=occ[d]||[]).push([a,b]);}
 BANKS.forEach(function(b){DECKS.forEach(function(d){if(d>=b.lo&&d<=b.hi)take(d,X(b.f)-9,X(b.f)+9);});});
 var big='',small='',bigs=[];
 P.forEach(function(p){var lb=BIG[p.id];if(!lb)return;var x=X(p.f),y=Y(p.d),w=lb.length*12+10;
  bigs.push({p:p,lb:lb,x:x,y:y,w:w});take(p.d,x-17,x+17);
 });
 bigs.forEach(function(o){var p=o.p,x=o.x,w=o.w,i=DECKS.indexOf(p.d),up=DECKS[i-1],dn=DECKS[i+1],lx=0,ly,anc='middle';
  if(LSIDE[p.id]==='r'){lx=18;ly=5;anc='start';take(p.d,x+17,x+17+w);}
  else if(!up){ly=-19;}
  else if(p.d!==4&&!hit(up,x-w/2,x+w/2)){ly=-19;take(up,x-w/2,x+w/2);}
  else if(p.d===4||(dn&&!hit(dn,x-w/2,x+w/2))){ly=31;if(dn)take(dn,x-w/2,x+w/2);}
  else{lx=18;ly=5;anc='start';take(p.d,x+17,x+17+w);}
  big+='<g class="sn-pi big" data-k="'+p.id+'" transform="translate('+x.toFixed(1)+','+o.y.toFixed(1)+')"><circle r="14"/><text class="e" y="5.5">'+p.ic+'</text><text class="l" x="'+lx+'" y="'+ly+'" style="text-anchor:'+anc+'">'+o.lb+'</text></g>';
 });
 P.forEach(function(p){if(BIG[p.id])return;var x=X(p.f);if(hit(p.d,x-10,x+10))return;take(p.d,x-10,x+10);
  small+='<g class="sn-pi" data-k="'+p.id+'" transform="translate('+x.toFixed(1)+','+Y(p.d).toFixed(1)+')"><circle class="hit" r="17" style="fill:transparent;stroke:none"/><circle r="9.5"/><text class="e" y="4.5">'+p.ic+'</text></g>';
 });
 return '<g class="sn-icons">'+small+big+'</g>';
}
function pathOf(steps){return steps.map(function(s){return [X(s.f),Y(s.d)];});}

/* ---------- 介面 ---------- */
var CSS='\
.sn{--bg:#f4f0e8;--card:#fffdf9;--ink:#13263d;--muted:#6f6a5f;--line:#e4dccd;--accent:#d9542b;--done:#a9a397;--lift:#3f9a4f;color:var(--ink);font-family:-apple-system,"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif;max-width:760px;margin:0 auto;padding:0 0 96px;-webkit-tap-highlight-color:transparent}\
.sn *{box-sizing:border-box}\
.sn button{font:inherit;color:inherit;cursor:pointer}\
.sn-pick{background:var(--card);border:1px solid var(--line);border-radius:14px;margin:10px 12px 0;padding:4px 0;position:relative}\
.sn-sel{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;padding:10px 54px 10px 14px;text-align:left;min-height:58px}\
.sn-sel+.sn-sel{border-top:1px solid var(--line)}\
.sn-lab{flex:none;width:34px;font-size:13px;color:var(--muted);font-weight:700}\
.sn-sel .sn-v{flex:1;min-width:0}\
.sn-sel b{display:block;font-size:17px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\
.sn-sel small{display:block;font-size:12.5px;color:var(--muted);margin-top:1px}\
.sn-sel.empty b{color:var(--accent)}\
.sn-sel .sn-i{flex:none;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:16px;background:var(--bg)}\
.sn-swap{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:38px;height:38px;border-radius:50%;border:1px solid var(--line);background:var(--card);font-size:18px;display:flex;align-items:center;justify-content:center}\
.sn-swap:active{background:var(--bg)}\
.sn-quick{display:flex;gap:8px;overflow-x:auto;padding:10px 12px 2px;scrollbar-width:none}\
.sn-quick::-webkit-scrollbar{display:none}\
.sn-chip{flex:none;border:1px solid var(--line);background:var(--card);border-radius:20px;padding:8px 13px;font-size:14.5px;font-weight:600;white-space:nowrap}\
.sn-chip.on{background:var(--ink);color:#fff;border-color:var(--ink)}\
.sn-qlab{font-size:12px;color:var(--muted);padding:10px 14px 0}\
.sn-map{position:sticky;top:0;z-index:4;background:var(--bg);padding:8px 8px 4px;margin-top:8px;border-bottom:1px solid var(--line)}\
.sn-dirs{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;color:var(--muted);padding:0 4px 4px}.sn-dirs .h{font-weight:500;font-size:11.5px;color:var(--accent)}.sn-dirs .h[hidden]{display:none}\
.sn-mapwrap{display:flex;align-items:flex-start}.sn-decks{flex:none;display:block}.sn-scroll{flex:1;min-width:0;overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;scrollbar-width:thin;border-radius:8px}\
.sn-ship{display:block}\
.sn-pi{cursor:pointer}.sn-pi circle{fill:#fffdf9;stroke:#c9bfae;stroke-width:1}.sn-pi .e{font-size:12.5px;text-anchor:middle}.sn-pi.big circle{stroke:#d9542b;stroke-width:2.4;fill:#fff}.sn-pi.big .e{font-size:16px}.sn-pi .l{font-size:12.5px;font-weight:800;fill:#13263d;text-anchor:middle;paint-order:stroke;stroke:#fffdf9;stroke-width:4px;stroke-linejoin:round}\
.sn-pi.near circle{stroke:#d9542b;stroke-width:2.6;fill:#fff3ec}.sn-pi.near{animation:snn 1.4s ease-in-out infinite;transform-box:fill-box;transform-origin:center}.sn-pi.flash circle{fill:#ffe1d2;stroke:#d9542b;stroke-width:3}\
@keyframes snn{50%{opacity:.55}}\
.sn-room circle{fill:#13263d;stroke:#fff;stroke-width:2.4}.sn-room .e{font-size:15px;text-anchor:middle}.sn-room .l{font-size:12.5px;font-weight:800;fill:#13263d;text-anchor:middle;paint-order:stroke;stroke:#fffdf9;stroke-width:4px}\
.sn-tip{display:flex;gap:10px;align-items:flex-start;margin:6px 2px 0;background:#13263d;color:#fff;border-radius:12px;padding:10px 12px}.sn-tip[hidden]{display:none}.sn-tip .i{font-size:24px;line-height:1}.sn-tip .t{flex:1;min-width:0}.sn-tip b{display:block;font-size:15.5px}.sn-tip small{display:block;font-size:12.5px;opacity:.8;margin-top:2px;line-height:1.4}.sn-tip .bs{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}.sn-tip .bs button{border:0;border-radius:8px;padding:7px 11px;font-size:13.5px;font-weight:700;background:#fff;color:#13263d}.sn-tip .bs .ghost{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.4)}\
.sn-near{margin:8px -14px 0 0;padding-right:14px;display:flex;gap:6px;flex-wrap:nowrap;overflow-x:auto;align-items:center;scrollbar-width:none}.sn-near::-webkit-scrollbar{display:none}.sn-near>*{flex:none}.sn-near>span{font-size:12px;color:var(--muted);font-weight:700;margin-right:2px}.sn-nc{border:1px solid var(--line);background:var(--bg);border-radius:16px;padding:5px 10px;font-size:13.5px;font-weight:600;white-space:nowrap}\
.sn-hull{fill:#fffdf9}.sn-hullline{fill:none;stroke:#2a4563;stroke-width:1.6;stroke-linejoin:round}.sn-yc{fill:#e9c77a;opacity:.42}.sn-glass{fill:#2a4563;opacity:.45}.sn-dome{fill:url(#sndome);stroke:#13263d;stroke-width:1.4}.sn-domeline{stroke:#fff;stroke-opacity:.13;stroke-width:1.2}.sn-logo circle{fill:#13263d;stroke:#d9b25f;stroke-width:1.6}.sn-logo path{fill:#d9b25f}.sn-stack{stroke:#1b2a3d;stroke-width:5;stroke-linecap:round}.sn-deco{fill:none;stroke:#2a4563;stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}.sn-deco.thin{stroke-width:1.2}.sn-radar{fill:#2a4563}.sn-slide{fill:none;stroke-width:3.4;stroke-linecap:round}.sn-slide.s1{stroke:#2f8fc4}.sn-slide.s2{stroke:#f2b134}.sn-slide.s3{stroke:#e0603a}.sn-sea{fill:#d6e6ee}.sn-wave{fill:none;stroke:#b3cfdc;stroke-width:2}.sn-open{fill:url(#snsky)}.sn-open.roof{fill:#e3eef3}.sn-rail{fill:none;stroke:#8aa4b8;stroke-width:1}.sn-wood{fill:#c9a372}.sn-pool{fill:#5fb3d6}.sn-roof{fill:#bcd8e6;fill-opacity:.7;stroke:#5b8aa8;stroke-width:1.2}.sn-rooframe{stroke:#5b8aa8;stroke-width:1;opacity:.7}.sn-boat{fill:#ee7a2f;stroke:#c75d1c;stroke-width:.8}.sn-boatline{stroke:#fff;stroke-opacity:.55;stroke-width:1}.sn-davit{fill:none;stroke:#8aa4b8;stroke-width:1.4;stroke-linecap:round}.sn-win{fill:url(#snwin);opacity:.42}.sn-port{fill:#2a4563;opacity:.28}.sn-anchor circle{fill:#13263d}.sn-anchor path{fill:none;stroke:#fff;stroke-width:1;stroke-linecap:round}.sn-glassrail{fill:#bcd8e6;fill-opacity:.55}.sn-screen .fr{fill:#1b2a3d}.sn-screen .sc{fill:#2f5a80}.sn-screen .leg{stroke:#1b2a3d;stroke-width:2}.sn-screen .gl{stroke:#fff;stroke-opacity:.35;stroke-width:3;stroke-linecap:round}.sn-skynote{font-size:12px;fill:#6f8aa0;font-weight:600;text-anchor:middle;font-style:italic}.sn-name{font-size:10.5px;fill:#13263d;font-weight:800;letter-spacing:1.6px;text-anchor:middle;opacity:.75}.sn-boot{fill:#13263d}.sn-leg text{font-size:12px;fill:#6f6a5f;font-weight:600}\
.sn-deck line{stroke:#e4dccd;stroke-width:1}\
.sn-band{fill:transparent}\
.sn-deck.cur .sn-band{fill:rgba(217,84,43,.10)}\
.sn-deck.end .sn-band{fill:rgba(19,38,61,.06)}\
.sn-dn{font-size:15px;fill:#6f6a5f;text-anchor:end;font-weight:600}\
.sn-deck.cur .sn-dn{fill:#d9542b;font-weight:800}\
.sn-bank rect{fill:#3f9a4f;opacity:.85}\
.sn-bank text{font-size:14px;fill:#2f7d4f;text-anchor:middle;font-weight:700;paint-order:stroke;stroke:#f4f0e8;stroke-width:4px;stroke-linejoin:round}\
.sn-dir{font-size:15px;fill:#6f6a5f;font-weight:700}\
.sn-r{fill:none;stroke-linecap:round;stroke-linejoin:round}\
.sn-r.todo{stroke:#13263d;stroke-width:3;stroke-dasharray:2 7}\
.sn-r.next{stroke:#d9542b;stroke-width:5}\
.sn-r.done{stroke:#a9a397;stroke-width:5}\
.sn-node{fill:#fffdf9;stroke:#13263d;stroke-width:2}\
.sn-node.done{stroke:#a9a397;fill:#a9a397}\
.sn-flag{font-size:20px}\
.sn-me{transition:transform .45s cubic-bezier(.3,.7,.3,1)}\
.sn-me circle.d{fill:#d9542b;stroke:#fff;stroke-width:3}\
.sn-me circle.p{fill:#d9542b;opacity:.35;transform-box:fill-box;transform-origin:center;animation:snp 1.6s ease-out infinite}\
.sn-me text{font-size:18px;font-weight:800;fill:#fff;paint-order:stroke;stroke:#d9542b;stroke-width:5px;stroke-linejoin:round}\
@keyframes snp{0%{transform:scale(.6);opacity:.55}100%{transform:scale(2.4);opacity:0}}\
.sn-legend{display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:var(--muted);padding:4px 6px 2px}\
.sn-legend i{display:inline-block;width:18px;height:4px;border-radius:2px;vertical-align:middle;margin-right:4px}\
.sn-now{margin:6px 2px 4px;background:var(--card);border:1px solid var(--line);border-left:5px solid var(--accent);border-radius:12px;padding:10px 14px;touch-action:pan-y}\
.sn-now .sn-k{font-size:12.5px;color:var(--accent);font-weight:800;letter-spacing:.04em}\
.sn-now h2{font-size:18.5px;line-height:1.35;margin:3px 0 0;font-weight:800}\
.sn-now p{font-size:13.5px;color:var(--muted);margin:4px 0 0;line-height:1.45}\
.sn-now .sn-again{margin-top:8px;border:1px solid var(--line);background:var(--bg);border-radius:10px;padding:9px 14px;font-size:14.5px;font-weight:700}\
.sn-list{list-style:none;margin:12px 12px 0;padding:0}\
.sn-list li{display:flex;gap:10px;align-items:flex-start;padding:10px 4px;border-bottom:1px solid var(--line);cursor:pointer}\
.sn-list .n{flex:none;width:26px;height:26px;border-radius:50%;border:2px solid var(--ink);display:flex;align-items:center;justify-content:center;font-size:12.5px;font-weight:800;margin-top:1px}\
.sn-list .tx{flex:1;min-width:0;font-size:15px;line-height:1.45}\
.sn-list .tx small{display:block;color:var(--muted);font-size:12.5px}\
.sn-list li.done{color:var(--done)}\
.sn-list li.done .n{border-color:var(--done);background:var(--done);color:#fff}\
.sn-list li.done small{color:var(--done)}\
.sn-list li.cur .n{border-color:var(--accent);background:var(--accent);color:#fff}\
.sn-list li.cur .tx{font-weight:800}\
.sn-bar{position:fixed;left:0;right:0;bottom:0;z-index:20;display:flex;gap:10px;align-items:center;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:rgba(244,240,232,.96);border-top:1px solid var(--line);max-width:760px;margin:0 auto}\
.sn-bar button{flex:1;height:52px;border-radius:14px;border:1px solid var(--line);background:var(--card);font-size:17px;font-weight:800}\
.sn-bar button.go{background:var(--accent);border-color:var(--accent);color:#fff}\
.sn-bar button:disabled{opacity:.35}\
.sn-bar .c{flex:none;min-width:54px;text-align:center;font-size:14px;font-weight:800;color:var(--muted)}\
.sn-empty{margin:18px 14px;padding:18px 16px;border:1px dashed #cfc4b0;border-radius:14px;color:var(--muted);font-size:14.5px;line-height:1.6;text-align:center}\
.sn-foot{font-size:12px;color:var(--muted);margin:18px 14px 0;line-height:1.6}\
.sn-foot button{border:0;background:none;color:var(--ink);text-decoration:underline;padding:0;font-size:12px}\
.sn-pref{display:flex;gap:6px;margin:10px 12px 0}\
.sn-pref button{flex:1;border:1px solid var(--line);background:var(--card);border-radius:10px;padding:8px 6px;font-size:13.5px;font-weight:700}\
.sn-pref button.on{background:var(--ink);color:#fff;border-color:var(--ink)}\
.sn-sheet{position:fixed;inset:0;z-index:40;background:rgba(12,26,42,.45);display:flex;align-items:flex-end;justify-content:center}\
.sn-sheet[hidden]{display:none}\
.sn-panel{background:var(--bg);width:100%;max-width:760px;height:88vh;border-radius:18px 18px 0 0;display:flex;flex-direction:column;overflow:hidden;animation:snup .22s ease-out}\
@keyframes snup{from{transform:translateY(30px);opacity:.6}to{transform:none;opacity:1}}\
.sn-ph{display:flex;align-items:center;gap:8px;padding:12px 12px 8px}\
.sn-ph h3{flex:1;font-size:17px;margin:0}\
.sn-ph button{border:0;background:none;font-size:15px;font-weight:700;padding:8px;color:var(--accent)}\
.sn-search{margin:0 12px 6px;display:block;width:calc(100% - 24px);font-size:16px;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink)}\
.sn-search:focus{outline:2px solid var(--accent);outline-offset:1px}\
.sn-res{flex:1;overflow-y:auto;padding:0 12px 24px;-webkit-overflow-scrolling:touch}\
.sn-gh{font-size:12.5px;font-weight:800;color:var(--muted);margin:14px 2px 4px;display:flex;gap:6px}\
.sn-gh span{font-weight:500}\
.sn-it{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;border-bottom:1px solid var(--line);background:none;padding:10px 2px;min-height:52px}\
.sn-it .e{flex:none;width:30px;text-align:center;font-size:18px}\
.sn-it b{display:block;font-size:15.5px;font-weight:700}\
.sn-it small{display:block;font-size:12px;color:var(--muted)}\
.sn-it .w{flex:none;margin-left:auto;font-size:12px;color:var(--muted);text-align:right}\
.sn-it.ours{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px;margin-top:4px}\
.sn-roomset{display:flex;gap:8px;align-items:center;margin:8px 0 0;font-size:14px}\
.sn-roomset input{width:110px;font-size:16px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink)}\
.sn-roomset button{border:1px solid var(--ink);background:var(--ink);color:#fff;border-radius:10px;padding:8px 14px;font-weight:700}\
.sn button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}\
';

function mount(el,opt){
 opt=opt||{};
 if(!document.getElementById('sn-css')){var st=document.createElement('style');st.id='sn-css';st.textContent=CSS;document.head.appendChild(st);}
 var S={from:store('from')||'room',to:store('to')||'',pref:store('pref')||'lift',cur:0,steps:[],pick:null};
 el.classList.add('sn');
 el.innerHTML=
  '<div class="sn-pick">'
  +'<button class="sn-sel" data-w="from"><span class="sn-lab">我在</span><span class="sn-i"></span><span class="sn-v"><b></b><small></small></span></button>'
  +'<button class="sn-sel" data-w="to"><span class="sn-lab">要去</span><span class="sn-i"></span><span class="sn-v"><b></b><small></small></span></button>'
  +'<button class="sn-swap" title="起點終點對調" aria-label="起點終點對調">⇅</button></div>'
  +'<div class="sn-qlab">常去的地方（點一下當目的地）</div><div class="sn-quick"></div>'
  +'<div class="sn-pref" role="group" aria-label="上下樓方式"><button data-p="lift">🛗 搭電梯</button><button data-p="stairs">🚶 走樓梯</button></div>'
  +'<div class="sn-map"><div class="sn-dirs"><span>◀ 船尾 AFT</span><span class="h">← 左右滑看整艘船，點圖示看是什麼 →</span><span>船頭 FORWARD ▶</span></div>'
  +'<div class="sn-mapwrap"><svg class="sn-decks" viewBox="0 0 '+DW+' '+H+'" aria-hidden="true">'+deckSvg()+'</svg><div class="sn-scroll"><svg class="sn-ship" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="榮耀號側面圖"><g class="sn-base">'+svgBase()+'</g><g class="sn-route"></g></svg></div></div>'
  +'<div class="sn-legend"><span><i style="background:#a9a397"></i>走過</span><span><i style="background:#d9542b"></i>下一段</span><span><i style="background:repeating-linear-gradient(90deg,#13263d 0 3px,transparent 3px 7px)"></i>還沒走</span><span><i style="background:#3f9a4f;height:10px;width:6px"></i>電梯／樓梯</span></div><div class="sn-tip" hidden></div><div class="sn-nowslot"></div></div>'
  +'<div class="sn-body"></div>'
  +'<div class="sn-foot">位置依 MSC 官方甲板圖估算，只分船頭、船中、船尾；房號以外的設施名稱照船上英文指標。船上實際開放與動線以現場公告為準。<br>我們房間：<b class="sn-rn"></b>　<button class="sn-chg">改房號</button></div>'
  +'<div class="sn-bar"><button class="pv">‹ 上一步</button><span class="c"></span><button class="nx go">下一步 ›</button></div>'
  +'<div class="sn-sheet" hidden><div class="sn-panel" role="dialog" aria-modal="true"><div class="sn-ph"><h3></h3><button class="sn-x">關閉</button></div>'
  +'<input class="sn-search" type="search" placeholder="搜尋地點，或輸入房號（例如 11206）" enterkeyhint="search"><div class="sn-res"></div></div></div>';
 var $=function(s){return el.querySelector(s);},$$=function(s){return [].slice.call(el.querySelectorAll(s));};

 function setSel(w){
  var b=$('.sn-sel[data-w="'+w+'"]'),p=placeOf(S[w]);
  b.classList.toggle('empty',!p);
  b.querySelector('.sn-i').textContent=p?p.ic:(w==='to'?'？':'●');
  b.querySelector('b').textContent=p?p.zh:(w==='to'?'點這裡選目的地':'點這裡選目前位置');
  b.querySelector('small').textContent=p?where(p)+(p.room?'':'・'+p.en):'也可以直接點下面常去的地方';
 }
 function quick(){
  $('.sn-quick').innerHTML=QUICK.map(function(k){var p=placeOf(k);return p?'<button class="sn-chip'+(S.to===k?' on':'')+'" data-k="'+k+'">'+(k==='room'?'🛏':p.ic)+' '+QLAB[k]+'</button>':'';}).join('');
 }
 function save(){store('from',S.from);store('to',S.to||null);store('pref',S.pref);}
 function build(){
  setSel('from');setSel('to');quick();save();
  $$('.sn-pref button').forEach(function(b){b.classList.toggle('on',b.getAttribute('data-p')===S.pref);});
  $('.sn-rn').textContent=store('room')||'11206';
  var a=placeOf(S.from),b=placeOf(S.to);
  if(!a||!b||(a.id===b.id)){
   S.steps=a?[{d:a.d,f:a.f,t:'',s:'',kind:'start'}]:[];S.cur=0;
   $('.sn-nowslot').innerHTML='';$('.sn-body').innerHTML='<div class="sn-empty">'+(a&&b?'起點和終點一樣，換一個目的地吧。':'選好「要去」哪裡，下面就會一步步教你怎麼走、搭哪部電梯。<br>側面圖會標出你現在在哪，走過的路變灰色。')+'</div>';
   draw();bar();return;
  }
  S.steps=plan(a,b,S.pref);S.cur=0;render();
 }
 function render(){
  var st=S.steps,c=S.cur,s=st[c];
  var mins=minutes(st.reduce(function(m,x,i){return i?m+meters(x.f-st[i-1].f)+Math.abs(x.d-st[i-1].d)*6:m;},0));
  $('.sn-nowslot').innerHTML='<div class="sn-now" aria-live="polite"><div class="sn-k">'+(s.kind==='end'?'到了':'第 '+(c+1)+' 步，共 '+st.length+' 步')+(c===0?'・全程約 '+mins+' 分鐘':'')+'</div><h2>'+esc(s.t)+'</h2>'+(s.s?'<p>'+esc(s.s)+'</p>':'')
   +nearHtml(c)+(s.kind==='end'?'<button class="sn-again">📍 我到了，從這裡出發去別的地方</button>':'')+'</div>';
  $('.sn-body').innerHTML='<ol class="sn-list">'+st.map(function(x,i){return '<li class="'+(i<c?'done':i===c?'cur':'')+'" data-i="'+i+'"><span class="n">'+(i<c?'✓':i+1)+'</span><span class="tx">'+esc(x.t)+(x.s?'<small>'+esc(x.s)+'</small>':'')+'</span></li>';}).join('')+'</ol>';
  draw();bar();
 }
 function nearOf(c){
  var st=S.steps,s=st[c];if(!s)return [];var a,b,ref;
  if(c===0||s.kind==='end'){a=s.f-.03;b=s.f+.03;ref=s.f;}
  else{var p=st[c-1];if(p.d!==s.d||Math.abs(p.f-s.f)<.004)return [];a=Math.min(p.f,s.f)-.006;b=Math.max(p.f,s.f)+.006;ref=p.f;}
  var ends=[st[0],st[st.length-1]];
  return P.filter(function(q){return q.d===s.d&&q.f>=a&&q.f<=b&&!ends.some(function(e){return e.d===q.d&&Math.abs(e.f-q.f)<.0005;});})
   .sort(function(x,y){return Math.abs(x.f-ref)-Math.abs(y.f-ref);}).slice(0,6);
 }
 function nearHtml(c){
  var n=nearOf(c);if(!n.length)return '';
  var lab=c===0?'附近有':(S.steps[c].kind==='end'?'旁邊還有':'沿路看得到');
  return '<div class="sn-near"><span>'+lab+'</span>'+n.map(function(q){return '<button class="sn-nc" data-k="'+q.id+'">'+q.ic+' '+esc(q.zh)+'</button>';}).join('')+'</div>';
 }
 function tip(k){
  var p=BYID[k],t=$('.sn-tip');if(!p){t.hidden=true;return;}
  $$('.sn-pi.flash').forEach(function(x){x.classList.remove('flash');});
  var g=el.querySelector('.sn-pi[data-k="'+k+'"]');if(g){g.classList.add('flash');center(X(p.f),true);}
  t.innerHTML='<span class="i">'+p.ic+'</span><span class="t"><b>'+esc(p.zh)+'</b><small>'+p.d+' 樓・'+zone(p.f)+'（'+esc(p.en)+'）'+(p.note?'<br>'+esc(p.note):'')+'</small><span class="bs"><button data-go="'+p.id+'">帶我去這裡</button><button class="ghost" data-tipx>關閉</button></span></span>';
  t.hidden=false;
 }
 function sizeMap(){
  var sc=$('.sn-scroll'),sh=$('.sn-ship'),dk=$('.sn-decks');if(!sc)return;
  var h=Math.min(Math.max(innerHeight*.34,200),320),w=h*W/H,avail=sc.parentNode.clientWidth-h*DW/H;
  if(avail>w){w=avail;h=w*H/W;}
  sh.style.width=w+'px';sh.style.height=h+'px';dk.style.width=(h*DW/H)+'px';dk.style.height=h+'px';
  var hint=$('.sn-dirs .h');if(hint)hint.hidden=w<=avail+2;
 }
 function center(x,smooth){
  var sc=$('.sn-scroll'),sh=$('.sn-ship');if(!sc||!sh.clientWidth)return;
  var left=x*sh.clientWidth/W-sc.clientWidth/2;
  if(sc.scrollTo)sc.scrollTo({left:Math.max(0,left),behavior:smooth?'smooth':'auto'});else sc.scrollLeft=left;
 }
 function bar(){
  var n=S.steps.length,c=S.cur,on=n>1;
  $('.sn-bar').style.display=on?'':'none';
  $('.sn-bar .pv').disabled=c<=0;$('.sn-bar .nx').disabled=c>=n-1;
  $('.sn-bar .nx').textContent=c>=n-2?'抵達 ›':'下一步 ›';
  $('.sn-bar .c').textContent=on?(c+1)+' / '+n:'';
 }
 function draw(){
  var st=S.steps,c=S.cur,g=$('.sn-route'),h='';
  $$('.sn-deck').forEach(function(d){var dn=+d.getAttribute('data-d');d.classList.toggle('cur',!!st[c]&&st[c].d===dn);d.classList.toggle('end',st.length>1&&st[st.length-1].d===dn&&st[c].d!==dn);});
  if(!st.length){var rp0=placeOf('room');g.innerHTML=rp0?'<g class="sn-room" transform="translate('+X(rp0.f)+','+Y(rp0.d)+')"><circle r="13"/><text class="e" y="5">🛏</text><text class="l" y="-18">我們房間</text></g>':'';$$('.sn-pi.near').forEach(function(x){x.classList.remove('near');});return;}
  var pts=pathOf(st);
  for(var i=1;i<pts.length;i++){
   var cls=i<=c?'done':(i===c+1?'next':'todo');
   var a=pts[i-1],b=pts[i],d='M'+a[0]+' '+a[1]+' L'+b[0]+' '+b[1];
   h+='<path class="sn-r '+cls+'" d="'+d+'"/>';
  }
  if(pts.length>1){
   h+='<circle class="sn-node done" cx="'+pts[0][0]+'" cy="'+pts[0][1]+'" r="5"/>';
   var e=pts[pts.length-1];h+='<text class="sn-flag" x="'+(e[0]-4)+'" y="'+(e[1]-4)+'">🏁</text>';
  }
  var m=pts[c];
  var flip=m[0]>W-90||BANKS.some(function(b){var dx=X(b.f)-m[0];return dx>8&&dx<70;});
  var rp=placeOf('room'),meLow=rp&&Math.abs(X(rp.f)-m[0])<60&&Math.abs(Y(rp.d)-m[1])<6;
  h+='<g class="sn-me" style="transform:translate('+m[0]+'px,'+m[1]+'px)"><circle class="p" r="9"/><circle class="d" r="8"/><text x="'+(flip?-14:14)+'" y="'+(meLow?24:-12)+'" text-anchor="'+(flip?'end':'start')+'">'+st[c].d+'F</text></g>';
  if(rp){var rx=X(rp.f),ry=Y(rp.d);h='<g class="sn-room" transform="translate('+rx+','+ry+')"><circle r="13"/><text class="e" y="5">🛏</text><text class="l" y="-18">我們房間</text></g>'+h;}
  var nk={};nearOf(c).forEach(function(q){nk[q.id]=1;});
  $$('.sn-pi').forEach(function(x){x.classList.toggle('near',!!nk[x.getAttribute('data-k')]);});
  var old=g.querySelector('.sn-me'),prev=old&&old.style.transform;
  g.innerHTML=h;
  center(m[0],!!prev);
  if(prev){var me=g.querySelector('.sn-me'),to=me.style.transform;me.style.transition='none';me.style.transform=prev;me.getBoundingClientRect();me.style.transition='';me.style.transform=to;}
 }
 function go(i){i=Math.max(0,Math.min(S.steps.length-1,i));if(i===S.cur)return;S.cur=i;render();}

 /* 選地點 */
 function openPick(w){
  S.pick=w;var sh=$('.sn-sheet');sh.hidden=false;
  sh.querySelector('h3').textContent=w==='from'?'我現在在哪？':'要去哪裡？';
  var q=sh.querySelector('.sn-search');q.value='';list('');
  setTimeout(function(){if(matchMedia('(min-width:700px)').matches)q.focus();},50);
  document.documentElement.style.overflow='hidden';
 }
 function closePick(){$('.sn-sheet').hidden=true;S.pick=null;document.documentElement.style.overflow='';}
 function item(p,key,ours){return '<button class="sn-it'+(ours?' ours':'')+'" data-k="'+esc(key)+'"><span class="e">'+p.ic+'</span><span><b>'+esc(p.zh)+'</b><small>'+esc(p.room?(p.note||''):p.en)+'</small></span><span class="w">'+p.d+' 樓<br>'+(p.room?'':zone(p.f))+'</span></button>';}
 function list(q){
  q=q.trim().toLowerCase();var h='',r=placeOf('room');
  var digits=q.replace(/\D/g,'');
  if(digits.length>=4){var c=cabin(digits);
   h+=c?item(roomPlace(c,'房間 '+c.n,false),'c'+c.n,true)+(c.guess?'':'<div class="sn-roomset"><span>把 '+c.n+' 設成我們房間？</span><button data-room="'+c.n+'">設定</button></div>')
       :'<div class="sn-empty">找不到 '+esc(digits)+' 這個房號，請確認是 4–5 位數。</div>';
  }
  if(!q&&r)h+=item(r,'room',true);
  var hit=P.filter(function(p){return !q||digits.length>=4?!q:((p.zh+' '+p.en+' '+p.kw).toLowerCase().indexOf(q)>=0||String(p.d)===q||q===p.d+'樓');});
  if(q&&!digits&&!hit.length)h+='<div class="sn-empty">找不到「'+esc(q)+'」。可以試試：自助餐、泳池、躺椅、大電視、SPA、熱療、服務台。</div>';
  DECKS.forEach(function(d){var ps=hit.filter(function(p){return p.d===d;}).sort(function(a,b){return a.f-b.f;});
   if(ps.length)h+='<div class="sn-gh">'+d+' 樓<span>'+DECK_INFO[d]+'</span></div>'+ps.map(function(p){return item(p,p.id);}).join('');});
  $('.sn-res').innerHTML=h;
 }
 el.addEventListener('click',function(e){
  var t=e.target.closest('button,li[data-i]');if(!t||!el.contains(t))return;
  if(t.classList.contains('sn-sel'))return openPick(t.getAttribute('data-w'));
  if(t.classList.contains('sn-swap')){var x=S.from;S.from=S.to||S.from;S.to=x;return build();}
  if(t.classList.contains('sn-chip')){S.to=t.getAttribute('data-k');if(S.to===S.from)S.from='room'===S.to?'':'room';build();return scrollToMap();}
  if(t.hasAttribute('data-p')){S.pref=t.getAttribute('data-p');return build();}
  if(t.classList.contains('pv'))return go(S.cur-1);
  if(t.classList.contains('nx'))return go(S.cur+1);
  if(t.matches('li[data-i]'))return go(+t.getAttribute('data-i'));
  if(t.classList.contains('sn-again')){S.from=S.to;S.to='';build();return openPick('to');}
  if(t.classList.contains('sn-x'))return closePick();
  if(t.classList.contains('sn-nc'))return tip(t.getAttribute('data-k'));
  if(t.hasAttribute('data-tipx')){$('.sn-tip').hidden=true;$$('.sn-pi.flash').forEach(function(x){x.classList.remove('flash');});return;}
  if(t.hasAttribute('data-go')){var k2=t.getAttribute('data-go');$('.sn-tip').hidden=true;S.to=k2;if(S.from===k2)S.from='room'===k2?'':'room';build();return scrollToMap();}
  if(t.hasAttribute('data-room')){store('room',t.getAttribute('data-room'));if(S.pick)S[S.pick]='room';closePick();return build();}
  if(t.classList.contains('sn-chg')){var v=prompt('我們房間的房號（例如 11206）',store('room')||'11206');if(v&&cabin(v)){store('room',String(cabin(v).n));build();}else if(v)alert('找不到這個房號');return;}
  if(t.classList.contains('sn-it')){var k=t.getAttribute('data-k');S[S.pick]=k;var other=S.pick==='from'?'to':'from';if(S[other]===k)S[other]='';closePick();build();if(S.from&&S.to)scrollToMap();return;}
 });
 $('.sn-sheet').addEventListener('click',function(e){if(e.target===this)closePick();});
 $('.sn-ship').addEventListener('click',function(e){var g=e.target.closest('.sn-pi');if(g)tip(g.getAttribute('data-k'));});
 addEventListener('resize',function(){sizeMap();});
 $('.sn-search').addEventListener('input',function(){list(this.value);});
 document.addEventListener('keydown',function(e){if(!el.offsetParent)return;if(e.key==='Escape'&&S.pick)closePick();else if(!S.pick&&e.target.tagName!=='INPUT'){if(e.key==='ArrowRight')go(S.cur+1);if(e.key==='ArrowLeft')go(S.cur-1);}});
 /* 左右滑換步驟 */
 var sx=null,sy=0;
 $('.sn-map').addEventListener('touchstart',function(e){if(!e.target.closest('.sn-now'))return;sx=e.touches[0].clientX;sy=e.touches[0].clientY;},{passive:true});
 $('.sn-map').addEventListener('touchend',function(e){if(sx===null)return;var dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy;sx=null;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5)go(S.cur+(dx<0?1:-1));},{passive:true});
 function scrollToMap(){var m=$('.sn-map');if(m.getBoundingClientRect().top<0||m.getBoundingClientRect().top>innerHeight*.5)m.scrollIntoView({behavior:'smooth',block:'start'});}
 sizeMap();build();
 return {go:go,state:S,plan:plan,cabin:cabin};
}
var API={mount:mount,plan:plan,cabin:cabin,places:P,banks:BANKS,placeOf:placeOf};
root.ShipNav=API;
API.source='('+factory.toString()+')(window);';
})(typeof window!=='undefined'?window:globalThis);
