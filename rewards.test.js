import test from "node:test";
import assert from "node:assert/strict";
import { wallet, update, gifts } from "./public/rewards.js";
test("daily rollover and bank", () => {
  const w = wallet();
  for (let day = 0; day < 8; day++) {
    assert.equal(
      update(w, "claim", null, day * 86400000).earned,
      gifts[day % 7],
    );
    assert.equal(update(w, "claim", null, day * 86400000 + 9999).earned, 0);
    update(w, "win");
  }
  assert.equal(w.bank, 1500);
  assert.equal(update(w, "bank").earned, 1500);
  assert.equal(update(w, "bank").earned, 0);
});
