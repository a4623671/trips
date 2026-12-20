// 預覽用假資料（只在 preview 分支，不會上線）：模擬三個人已經投過票
(() => {
  const props = [
    {id:"p1",ts:"2027-01-02T10:00:00Z",by:"年",kind:"food",place:"sapporo-2027",title:"二条市場 海鮮丼",intro:"一早去吃海鮮丼，市場 7 點開。",where:"二条市場",reason:"",status:"confirmed"},
    {id:"p2",ts:"2027-01-02T11:00:00Z",by:"帆",kind:"food",place:"sapporo-2027",title:"湯咖哩 GARAKU",intro:"排隊名店，冬天很暖。",where:"狸小路",reason:"",status:"confirmed"},
    {id:"p3",ts:"2027-01-03T09:00:00Z",by:"瑜",kind:"spot",place:"sapporo-2027",title:"白色戀人公園",intro:"",where:"宮之澤",reason:"",status:"confirmed"},
    {id:"p4",ts:"2027-01-03T10:00:00Z",by:"瑜",kind:"spot",place:"sapporo-2027",title:"札幌雪祭 大通會場",intro:"",where:"大通公園",reason:"",status:"confirmed"},
    {id:"p5",ts:"2027-01-04T10:00:00Z",by:"年",kind:"food",place:"sapporo-2027",title:"味噌拉麵 すみれ",intro:"",where:"中之島",reason:"",status:"confirmed"},
    {id:"p6",ts:"2027-01-04T12:00:00Z",by:"帆",kind:"shop",place:"sapporo-2027",title:"大丸札幌 地下美食街",intro:"",where:"札幌車站",reason:"",status:"confirmed"}];
  const data = {"proposals.json": props, "votes.json": {p1:["帆","年","瑜"],p2:["帆","年"],p3:["瑜","年"],p4:["瑜"]}};
  const enc = v => btoa(unescape(encodeURIComponent(JSON.stringify(v))));
  const name = u => new URL(u).pathname.split("/").pop();
  let n = 0;
  async function read(u) { await new Promise(r => setTimeout(r, 300)); return new Response(JSON.stringify({sha: (n++).toString(16).padStart(40,"0"), content: enc(data[name(u)])}), {status:200}); }
  async function write(u, {body}) { const b = JSON.parse(body); data[name(u)] = JSON.parse(decodeURIComponent(escape(atob(b.content)))); return new Response(JSON.stringify({content:{sha:"f".repeat(40)}}),{status:200}); }
  try { if (!localStorage.getItem("discuss_name_v1")) localStorage.setItem("discuss_name_v1", "帆"); } catch {}
  window.TripData = { read, write, askKey: () => false, gemini: async () => null, canWrite: () => true };
})();
