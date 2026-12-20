// 投票板（vote.js）的資料邏輯：投票、手機暫存疊加、排序、提議只多一筆
const assert = require("node:assert/strict");
const { existsSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");

const file = resolve(__dirname, "..", "vote.js");
const skip = !existsSync(file) && "這趟沒有投票板";
const V = skip ? null : require(file);

test("投票：加一票、重複加不會變兩票、取消後項目拿掉", { skip }, () => {
  let v = V.applyVote({}, "p1", "帆", true);
  v = V.applyVote(v, "p1", "帆", true);
  assert.deepEqual(v, { p1: ["帆"] });
  v = V.applyVote(v, "p1", "年", true);
  assert.deepEqual(v.p1, ["帆", "年"]);
  const before = JSON.stringify(v);
  const after = V.applyVote(v, "p1", "帆", false);
  assert.equal(JSON.stringify(v), before, "不改原本的物件");
  assert.deepEqual(V.applyVote(after, "p1", "年", false), {});
});

test("手機暫存的投票疊到伺服器最新的票上，不蓋掉別人", { skip }, () => {
  const server = { p1: ["年"], p2: ["瑜", "帆"] };
  const pend = { p1: { name: "帆", on: true }, p2: { name: "帆", on: false }, p3: { name: "帆", on: true } };
  assert.deepEqual(V.withPending(server, pend), { p1: ["年", "帆"], p2: ["瑜"], p3: ["帆"] });
});

test("排序：票多在前，同票先提議的在前；拒絕的不顯示", { skip }, () => {
  const list = V.visibleProposals([
    { id: "a", title: "A", ts: "2027-01-02" },
    { id: "b", title: "B", ts: "2027-01-01" },
    { id: "c", title: "C", ts: "2027-01-03" },
    { id: "d", title: "D", ts: "2027-01-04", status: "rejected" },
    null,
  ]);
  const order = V.ranked(list, { c: ["帆", "年"], a: ["帆"], b: ["年"] }).map(p => p.id);
  assert.deepEqual(order, ["c", "b", "a"]);
});

test("提議：格式和沖繩相同、只接在最後一筆後面、同名不重複", { skip }, () => {
  const p = V.makeProposal({ title: "  二条市場  ", kind: "food", where: "二条", intro: "海鮮丼" }, "帆", "sapporo-2027",
    new Date("2027-01-05T00:00:00Z"), "abc123");
  assert.deepEqual(p, { id: "pabc123", ts: "2027-01-05T00:00:00.000Z", by: "帆", kind: "food", place: "sapporo-2027",
    title: "二条市場", intro: "海鮮丼", where: "二条", reason: "", status: "confirmed" });
  assert.throws(() => V.makeProposal({ title: " " }, "帆", "x"));
  assert.equal(V.makeProposal({ title: "x", kind: "??" }, "帆", "x").kind, "spot");
  const remote = [{ id: "p0", title: "舊的" }];
  const r = V.appendProposal(remote, p);
  assert.equal(r.added, true);
  assert.deepEqual(r.list.slice(0, 1), remote, "前面不動");
  assert.equal(r.list.length, remote.length + 1);
  assert.equal(V.appendProposal(r.list, { ...p, id: "pzz" }).added, false, "同名不再加");
});

test("同一支手機幫不同人投：待送出的票分開記", { skip }, () => {
  const pend = {};
  pend[V.pendKey("p1", "帆")] = { id: "p1", name: "帆", on: true };
  pend[V.pendKey("p1", "年")] = { id: "p1", name: "年", on: true };
  assert.deepEqual(V.withPending({ p1: ["瑜"] }, pend), { p1: ["瑜", "帆", "年"] });
});

test("舊版只存在手機的票：只補送認得的候選、伺服器已有的不重送", { skip }, () => {
  const legacy = { "h-sapporo-0": ["帆", "年"], "h-otaru-1": ["帆"], "old-x": ["帆"] };
  const out = V.legacyPending(legacy, { "h-sapporo-0": ["年"] }, ["h-sapporo-0", "h-otaru-1"]);
  assert.deepEqual(Object.values(out).map(p => p.id + p.name).sort(), ["h-otaru-1帆", "h-sapporo-0帆"]);
});

test("起始候選＋提議合併，同 id 以提議的為準；前三名同票同名次", { skip }, () => {
  const list = V.mergeSeed([{ id: "a", title: "A" }, { id: "b", title: "B" }], [{ id: "b", title: "B2" }, { id: "c", title: "C" }]);
  assert.deepEqual(list.map(p => p.title).sort(), ["A", "B2", "C"]);
  const top = V.podium([{ id: "a", ts: "1" }, { id: "b", ts: "2" }, { id: "c", ts: "3" }, { id: "d", ts: "4" }, { id: "e", ts: "5" }],
    { a: [1, 2], b: [1, 2], c: [1], d: [1] });
  assert.deepEqual(top, { a: 1, b: 1, c: 3, d: 3 });
});

test("提議可以指定地區", { skip }, () => {
  assert.equal(V.makeProposal({ title: "x", place: "otaru" }, "帆", "sapporo-2027").place, "otaru");
  assert.equal(V.makeProposal({ title: "x" }, "帆", "sapporo-2027").place, "sapporo-2027");
});
