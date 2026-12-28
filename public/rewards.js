export const gifts = [50, 80, 100, 120, 150, 200, 400];
export const items = {
  classic: 0,
  mint: 120,
  berry: 180,
  sky: 250,
  ginger: 0,
  rose: 100,
  ocean: 150,
  plum: 200,
};
export const themes = Object.keys(items).slice(0, 4);
export function wallet(saved = {}, completed = 0) {
  return {
    coins: 150 + completed * 150,
    owned: ["classic", "ginger"],
    theme: "classic",
    avatar: "ginger",
    days: 0,
    last: -1,
    bank: 0,
    ...saved,
  };
}
export function update(w, action, item, now = Date.now()) {
  const day = Math.floor(now / 86400000);
  let earned = 0;
  if (action === "win") {
    w.bank = Math.min(1500, w.bank + 200);
    earned = 150;
  }
  if (action === "claim" && day > w.last) {
    w.last = day;
    earned = gifts[w.days % 7];
    w.days++;
  }
  if (action === "bank" && w.bank >= 1000) {
    earned = w.bank;
    w.bank = 0;
  }
  if (
    action === "equip" &&
    typeof item === "string" &&
    Object.hasOwn(items, item)
  ) {
    if (!w.owned.includes(item) && w.coins >= items[item]) {
      w.coins -= items[item];
      w.owned.push(item);
    }
    if (w.owned.includes(item))
      w[themes.includes(item) ? "theme" : "avatar"] = item;
  }
  w.coins += earned;
  return { wallet: w, earned, now };
}
