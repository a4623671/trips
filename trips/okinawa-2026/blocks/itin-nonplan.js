  var info=d.k==='2026-12-16'
   ?'登船日：建議 14:00 前抵達基隆港務大樓報到（船方報到 12:30–15:30），18:00 啟航。上午可逛廟口／正濱彩色屋／基隆塔，行李先寄港務大樓或車站置物櫃。'
   :'返抵基隆：07:00 靠港，入境通關後解散。肉類製品、生鮮不可帶，完整清單見「回台禁帶提醒」。';
  if(!d.arr)return '<div class="info">'+esc(info)+'</div>';
  // 回港日：列出靠港、下船通關、解散三段（時間以船方當日公告為準）
  var pier=esc(d.port)+'港（碼頭依船方公告）',pimg=PORTIMG[d.port]?('<img class="ph" loading="lazy" src="'+PORTIMG[d.port]+'" alt="'+pier+'">'):'';
  return dayHeadHTML(d,[['到港',d.arr],['下船','依公告'],['解散','通關後']],' 返抵')
   +'<div class="wxcard wxday" data-di="'+di+'"><div class="wx-wait">天氣讀取中…</div></div>'
   +'<div class="tl">'
   +'<div class="stop port"><h3>'+ICO.ship+'抵港</h3><div class="sub">'+d.arr+' 靠港・'+pier+'</div>'+pimg+'</div>'
   +'<div class="stop port"><h3>'+ICO.bag+'下船・入境通關</h3><div class="sub">依船方前一晚公告的時段分批下船，領行李後過證照查驗、海關與動植物檢疫。</div><img class="ph" loading="lazy" src="https://commons.wikimedia.org/wiki/Special:FilePath/West%20Passenger%20Terminal%2C%20Port%20of%20Keelung%2020140909%20night.jpg?width=960" alt="基隆港西岸旅客中心" onerror="this.style.display=\'none\'"></div>'
   +'<div class="stop port"><h3>'+ICO.home+'解散</h3><div class="sub">通關後在港區解散，各自返家。</div><img class="ph" loading="lazy" src="https://commons.wikimedia.org/wiki/Special:FilePath/South%20Entrance%2C%20TRA%20Keelung%20Station%2020190502.jpg?width=960" alt="基隆車站" onerror="this.style.display=\'none\'"></div>'
   +'</div>'
   +'<div class="health"><h3>'+ICO.shield+'回台禁帶</h3><ul><li>肉類製品（含肉鬆、肉乾、含肉月餅）一律不可帶，初犯罰 20 萬</li><li>新鮮蔬果、生乳、種子苗木不可帶</li><li>酒類免稅 1.5 公升、捲菸 200 支，超量主動申報</li></ul></div>';
