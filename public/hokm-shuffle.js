// A card is a bent strip. Integrate its tangent along the long edge to
// preserve the paper's length as the inner ends spring over each other.
function smooth(t, start, end) {
  const u = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return u * u * (3 - 2 * u);
}
function texture() {
  const img = new Image();
  img.src = "/hokm-back.webp";
  const tile = document.createElement("canvas");
  tile.width = 292;
  tile.height = 200;
  const ctx = tile.getContext("2d");
  ctx.translate(292, 0);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = "#151947";
  ctx.fillRect(0, 0, 200, 292);
  img.onload = () => ctx.drawImage(img, 0, 0, 200, 292);
  return tile;
}

export function riffle(deck, clock, opening, count, sound, elapsed) {
  const { shuffleAt, dealAt } = opening;
  if (elapsed >= dealAt) return;
  const canvas = document.createElement("canvas");
  canvas.className = "hk-riffle";
  deck.append(canvas);
  const ctx = canvas.getContext("2d");
  const back = texture(),
    stock = deck.querySelector(".hk-stock");
  const width = deck.offsetWidth;
  const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
  canvas.width = Math.round(width * 6 * dpr);
  canvas.height = Math.round(width * 4 * dpr);
  sound.play("riffle", undefined, shuffleAt - elapsed);
  const steps = 20;
  function draw(t) {
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cut = smooth(t, 30, 485),
      square = smooth(t, 1040, 1345);
    const turn = smooth(t, 5, 392) - smooth(t, 1500, 1900);
    const zoom = 1 + 0.58 * turn;
    const scale = (canvas.width / 6) * zoom;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(scale, scale);
    const angle = (-95 * (1 - turn) * Math.PI) / 180;
    const spread = 0.92 * cut - 0.31 * smooth(t, 465, 810) - 0.61 * square;
    const bow = smooth(t, 1160, 1345) - smooth(t, 1360, 1540);
    const depth = 0.15 + 0.11 * turn;
    const incline = 1 - 0.29 * turn;
    const skew = 0.41 * (cut - smooth(t, 450, 970));
    const bump = 0.042 * Math.sin(Math.PI * smooth(t, 1630, 1790));
    // A shadow under each half moves with its center of mass.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(0, 0.15);
      ctx.rotate(angle);
      ctx.translate(side * spread, 0);
      ctx.rotate(-side * skew);
      const shade = ctx.createRadialGradient(0, 0, 0.15, 0, 0, 1.08);
      shade.addColorStop(0, "#000b");
      shade.addColorStop(1, "#0000");
      ctx.scale(1, 0.75);
      ctx.fillStyle = shade;
      ctx.fillRect(-1.1, -1.1, 2.2, 2.2);
      ctx.restore();
    }
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      const z = i / (count - 1);
      const release = 602 + z * 485 + Math.sin(i * 1.7) * 6;
      const spring =
        (smooth(t, 424, 624) - smooth(t, release, release + 104)) *
        (0.74 + 0.26 * z);
      const arch = bow * (1 - smooth(t, 1285 + z * 190, 1365 + z * 190));
      const theta = angle - side * skew;
      const sin = Math.sin(theta),
        cos = Math.cos(theta);
      const level = (1 - z) * depth;
      const cx = side * spread * Math.cos(angle);
      const cy = side * spread * Math.sin(angle) * incline + level - bump;
      const left = -sin * 0.5,
        top = cos * 0.5 * incline;
      const path = new Path2D();
      let x = 0.73 * side,
        height = 0;
      const edge = [];
      for (let j = 0; j <= steps; j++) {
        if (j) {
          const u = (j - 0.5) / steps;
          const tangent =
            1.23 * spring * u * u + 0.89 * arch * Math.cos(Math.PI * u);
          x -= (side * Math.cos(tangent) * 1.46) / steps;
          height += (Math.sin(tangent) * 1.46) / steps;
        }
        const X = cx + cos * x,
          Y = cy + sin * x * incline - height;
        edge.push([X, Y]);
        const corner = j === 0 || j === steps ? 0.9 : 1;
        path.lineTo(X - left * corner, Y - top * corner);
      }
      for (let k = steps; k >= 0; k--) {
        const corner = k === 0 || k === steps ? 0.9 : 1;
        path.lineTo(edge[k][0] + left * corner, edge[k][1] + top * corner);
      }
      path.closePath();
      const face = i >= count - 2;
      ctx.lineJoin = "round";
      ctx.fillStyle = face ? "#10183e" : i % 3 === 0 ? "#99754a" : "#fff0cd";
      ctx.fill(path);
      ctx.lineWidth = 0.005;
      ctx.strokeStyle = "#503d28";
      ctx.stroke(path);
      if (!face) continue;
      // Map the illustrated back to each strip of the curved top surface.
      ctx.save();
      ctx.clip(path);
      for (let j = 0; j < steps; j++) {
        const [x0, y0] = edge[j],
          [x1, y1] = edge[j + 1];
        ctx.save();
        ctx.transform(x1 - x0, y1 - y0, left * 2, top * 2, x0 - left, y0 - top);
        ctx.drawImage(
          back,
          (j * back.width) / steps,
          0,
          back.width / steps,
          back.height,
          -0.08,
          0,
          1.16,
          1,
        );
        ctx.fillStyle = `rgba(255,235,173,${0.21 * spring * (j / steps) ** 3 + 0.13 * arch * Math.sin((j / steps) * Math.PI)})`;
        ctx.fillRect(0, 0, 1.02, 1);
        ctx.restore();
      }
      ctx.restore();
      ctx.strokeStyle = "#ffdda0";
      ctx.lineWidth = 0.012;
      ctx.stroke(path);
    }
  }
  let active = false;
  function frame() {
    if (!deck.isConnected) return;
    const now = clock.currentTime + elapsed;
    if (now >= dealAt) {
      canvas.remove();
      stock.style.removeProperty("visibility");
      return;
    }
    if (now >= shuffleAt) {
      if (!active) {
        stock.style.visibility = "hidden";
        active = true;
      }
      draw(now - shuffleAt);
    }
    requestAnimationFrame(frame);
  }
  frame();
}
