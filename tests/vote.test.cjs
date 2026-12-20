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
