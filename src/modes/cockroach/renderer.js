function cubicBezier(t, p0, p1, p2, p3) {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

function drawSpinyLeg(ctx, points, widths, side) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];

    const grad = ctx.createLinearGradient(p1.x, p1.y, p2.x, p2.y);
    grad.addColorStop(0, "#4a1c0a");
    grad.addColorStop(0.5, "#7e3315");
    grad.addColorStop(1, "#381205");

    ctx.strokeStyle = grad;
    ctx.lineWidth = widths[i];
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    if (i === 1) {
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const angle = Math.atan2(dy, dx);
      const spineCount = 6;

      ctx.strokeStyle = "#321005";
      ctx.lineWidth = 1.25;
      for (let s = 1; s <= spineCount; s++) {
        const t = s / (spineCount + 1);
        const sx = p1.x + dx * t;
        const sy = p1.y + dy * t;
        const spineLen = 5.5 + (s % 2) * 3.2;
        const spineAngle = angle + side * 0.65;

        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(
          sx + Math.cos(spineAngle) * spineLen,
          sy + Math.sin(spineAngle) * spineLen
        );
        ctx.stroke();
      }
    }
  }

  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  const endAngle = Math.atan2(last.y - prev.y, last.x - prev.x);
  ctx.strokeStyle = "#260b03";
  ctx.lineWidth = 1.1;
  for (const offset of [-0.45, 0.45]) {
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(
      last.x + Math.cos(endAngle + offset) * 6,
      last.y + Math.sin(endAngle + offset) * 6
    );
    ctx.stroke();
  }
  ctx.restore();
}

function drawAllLegs(ctx, gaitPhase, speedFactor, idleWiggle) {
  const stride = Math.min(1, speedFactor) * 26;
  const idleAmt = (1 - Math.min(1, speedFactor)) * 3.5;

  for (const side of [-1, 1]) {
    const frontPhase = gaitPhase + (side === -1 ? 0 : Math.PI);
    const frontSwing = Math.sin(frontPhase) * stride + Math.sin(idleWiggle + side) * idleAmt;
    const frontLift = Math.max(0, Math.cos(frontPhase)) * stride * 0.25;

    drawSpinyLeg(
      ctx,
      [
        { x: side * 18, y: -52 },
        { x: side * (50 + frontLift * 0.3), y: -76 + frontSwing * 0.45 },
        { x: side * (80 + frontLift * 0.5), y: -112 + frontSwing * 0.85 },
        { x: side * (100 + frontLift * 0.4), y: -145 + frontSwing * 1.15 },
      ],
      [7.5, 4.5, 2.2],
      side
    );

    const midPhase = gaitPhase + (side === -1 ? Math.PI : 0);
    const midSwing = Math.sin(midPhase) * stride + Math.sin(idleWiggle * 0.9 - side) * idleAmt;
    const midLift = Math.max(0, Math.cos(midPhase)) * stride * 0.25;

    drawSpinyLeg(
      ctx,
      [
        { x: side * 24, y: -8 },
        { x: side * (72 + midLift * 0.3), y: -14 + midSwing * 0.45 },
        { x: side * (114 + midLift * 0.5), y: 24 + midSwing * 0.9 },
        { x: side * (142 + midLift * 0.4), y: 58 + midSwing * 1.2 },
      ],
      [8.5, 5.0, 2.4],
      side
    );

    const rearPhase = gaitPhase + (side === -1 ? 0 : Math.PI);
    const rearSwing = Math.sin(rearPhase) * (stride * 1.15) + Math.sin(idleWiggle * 0.8 + side * 2) * idleAmt;
    const rearLift = Math.max(0, Math.cos(rearPhase)) * stride * 0.28;

    drawSpinyLeg(
      ctx,
      [
        { x: side * 24, y: 42 },
        { x: side * (76 + rearLift * 0.3), y: 66 + rearSwing * 0.4 },
        { x: side * (112 + rearLift * 0.5), y: 142 + rearSwing * 0.85 },
        { x: side * (134 + rearLift * 0.4), y: 208 + rearSwing * 1.15 },
      ],
      [9.5, 5.4, 2.5],
      side
    );
  }
}

function drawCerci(ctx, time, frozen = false) {
  const twitch = frozen ? 0 : Math.sin(time * 0.012) * 1.8;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.fillStyle = "#481909";
    ctx.beginPath();
    ctx.moveTo(side * 9, 148);
    ctx.quadraticCurveTo(side * 24, 168, side * 34 + twitch * side, 188);
    ctx.quadraticCurveTo(side * 16, 175, side * 4, 152);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(25, 8, 2, 0.45)";
    ctx.lineWidth = 0.8;
    for (let k = 1; k <= 4; k++) {
      const t = k / 5;
      const cx = side * (9 + t * 20);
      const cy = 152 + t * 30;
      ctx.beginPath();
      ctx.moveTo(cx - side * 3, cy - 1);
      ctx.lineTo(cx + side * 3, cy + 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawBodyAndWings(ctx, wingFlutter, time, squashed = false, wingSpread = 0) {
  if (!squashed) {
    ctx.save();
    ctx.fillStyle = "rgba(28, 14, 5, 0.24)";
    ctx.filter = "blur(10px)";
    ctx.beginPath();
    ctx.ellipse(8, 26, 56, 144, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const bodyGrad = ctx.createRadialGradient(-10, 10, 10, 0, 30, 152);
  bodyGrad.addColorStop(0, squashed ? "#752c0d" : "#943b13");
  bodyGrad.addColorStop(0.55, squashed ? "#4a1706" : "#5e1f08");
  bodyGrad.addColorStop(1, "#220802");

  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -64);
  ctx.bezierCurveTo(48, -56, 62, 16, 46, 108);
  ctx.bezierCurveTo(36, 154, 14, 166, 0, 166);
  ctx.bezierCurveTo(-14, 166, -36, 154, -46, 108);
  ctx.bezierCurveTo(-62, 16, -48, -56, 0, -64);
  ctx.closePath();
  ctx.fill();

  const flutterAngle = squashed
    ? wingSpread
    : wingFlutter > 0.01
      ? (0.12 + Math.sin(time * 0.085) * 0.07) * wingFlutter
      : 0;

  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 2, -46);
    ctx.rotate(-side * flutterAngle);
    ctx.translate(-side * 2, 46);

    const wingGrad = ctx.createLinearGradient(side * 10, -45, side * 35, 162);
    wingGrad.addColorStop(0, "rgba(136, 50, 16, 0.86)");
    wingGrad.addColorStop(0.58, "rgba(92, 30, 10, 0.78)");
    wingGrad.addColorStop(1, "rgba(65, 22, 8, 0.56)");

    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(side * 2, -46);
    ctx.bezierCurveTo(side * 46, -40, side * 60, 26, side * 44, 118);
    ctx.bezierCurveTo(side * 34, 162, side * 12, 174, -side * 6, 162);
    ctx.bezierCurveTo(-side * 12, 120, -side * 6, 20, side * 2, -46);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(40, 12, 4, 0.36)";
    ctx.lineWidth = 1;
    for (let v = 0; v < 7; v++) {
      ctx.beginPath();
      ctx.moveTo(side * (6 + v * 3), -36 + v * 6);
      ctx.quadraticCurveTo(
        side * (24 + v * 5),
        40 + v * 12,
        side * (10 + v * 5),
        148 - v * 6
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  if (squashed) {
    // 外壳压裂纹路
    ctx.save();
    ctx.strokeStyle = "rgba(26, 8, 2, 0.82)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-26, -12);
    ctx.lineTo(-4, 16);
    ctx.lineTo(28, 36);
    ctx.moveTo(-4, 16);
    ctx.lineTo(-22, 62);
    ctx.moveTo(8, 24);
    ctx.lineTo(32, -8);
    ctx.stroke();

    // 裂缝渗出的微量浅黄体液高光
    ctx.strokeStyle = "rgba(196, 162, 58, 0.55)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-20, -6);
    ctx.lineTo(-3, 18);
    ctx.lineTo(20, 32);
    ctx.stroke();
    ctx.restore();
  } else {
    const shineGrad = ctx.createLinearGradient(-22, -30, 14, 90);
    shineGrad.addColorStop(0, "rgba(255, 232, 204, 0.38)");
    shineGrad.addColorStop(0.45, "rgba(255, 212, 172, 0.09)");
    shineGrad.addColorStop(1, "rgba(255, 255, 255, 0)");

    ctx.fillStyle = shineGrad;
    ctx.beginPath();
    ctx.ellipse(-14, 24, 16, 78, -0.08, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPronotum(ctx) {
  const outerGrad = ctx.createRadialGradient(-6, -86, 6, 0, -80, 48);
  outerGrad.addColorStop(0, "#dca048");
  outerGrad.addColorStop(0.62, "#9e4d15");
  outerGrad.addColorStop(1, "#3b1405");

  ctx.fillStyle = outerGrad;
  ctx.beginPath();
  ctx.moveTo(0, -116);
  ctx.bezierCurveTo(34, -116, 52, -88, 44, -56);
  ctx.bezierCurveTo(34, -40, -34, -40, -44, -56);
  ctx.bezierCurveTo(-52, -88, -34, -116, 0, -116);
  ctx.closePath();
  ctx.fill();

  const innerGrad = ctx.createRadialGradient(0, -84, 4, 0, -80, 32);
  innerGrad.addColorStop(0, "#5e1f08");
  innerGrad.addColorStop(1, "#2a0b03");

  ctx.fillStyle = innerGrad;
  ctx.beginPath();
  ctx.moveTo(0, -102);
  ctx.bezierCurveTo(22, -106, 34, -84, 26, -64);
  ctx.bezierCurveTo(16, -54, 4, -58, 0, -64);
  ctx.bezierCurveTo(-4, -58, -16, -54, -26, -64);
  ctx.bezierCurveTo(-34, -84, -22, -106, 0, -102);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "rgba(255, 240, 218, 0.34)";
  ctx.beginPath();
  ctx.ellipse(-12, -92, 11, 6, -0.35, 0, Math.PI * 2);
  ctx.fill();
}

function drawHeadAndAntennae(ctx, antennaPhase, speedFactor, squashed = false) {
  ctx.fillStyle = "#2b0d04";
  ctx.beginPath();
  ctx.ellipse(0, -118, 15, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const side of [-1, 1]) {
    ctx.fillStyle = "#110502";
    ctx.beginPath();
    ctx.ellipse(side * 12, -118, 4.5, 6.5, side * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const speedSweep = squashed ? 10 : Math.min(1, speedFactor) * 28;
  for (const side of [-1, 1]) {
    const sway1 = squashed
      ? side * 24
      : Math.sin(antennaPhase * 1.3 + side * 1.2) * 16 + Math.sin(antennaPhase * 3.7 + side) * 6;
    const sway2 = squashed
      ? -side * 18
      : Math.cos(antennaPhase * 1.0 + side * 2.1) * 24 + Math.cos(antennaPhase * 2.9) * 8;

    ctx.save();
    ctx.lineCap = "round";

    const startX = side * 6;
    const startY = -124;
    const cp1X = side * (52 + speedSweep * 0.4) + sway1 * 0.4;
    const cp1Y = -195 + speedSweep * 0.5;
    const cp2X = side * (145 + speedSweep * 0.8) + sway1;
    const cp2Y = -238 + sway2 * 0.5 + speedSweep * 1.1;
    const endX = side * (228 + speedSweep * 0.6) + sway2;
    const endY = -188 + sway1 + speedSweep * 1.8;

    const segments = 20;
    for (let i = 0; i < segments; i++) {
      const t1 = i / segments;
      const t2 = (i + 1) / segments;

      const x1 = cubicBezier(t1, startX, cp1X, cp2X, endX);
      const y1 = cubicBezier(t1, startY, cp1Y, cp2Y, endY);
      const x2 = cubicBezier(t2, startX, cp1X, cp2X, endX);
      const y2 = cubicBezier(t2, startY, cp1Y, cp2Y, endY);

      ctx.strokeStyle = i < 7 ? "#4e1e0b" : "#7c3618";
      ctx.lineWidth = Math.max(0.55, 3.2 * (1 - t1 * 0.83));
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawLiveRoach(ctx, roach, now) {
  ctx.save();
  ctx.translate(roach.x, roach.y);
  ctx.rotate(roach.angle + Math.PI / 2);
  ctx.scale(roach.scale, roach.scale);

  const speedFactor = Math.min(1, roach.speed / 260);
  const idleWiggle = now * 0.004 + roach.id * 1.7;

  drawAllLegs(ctx, roach.gaitPhase, speedFactor, idleWiggle);
  drawCerci(ctx, now, false);
  drawBodyAndWings(ctx, roach.wingFlutter, now, false, 0);
  drawPronotum(ctx);
  drawHeadAndAntennae(ctx, roach.antennaPhase, speedFactor, false);

  ctx.restore();
}

/**
 * 绘制拍扁 + 爆浆效果的蟑螂尸体
 */
export function drawSquashedCorpse(ctx, corpse, now) {
  const remaining = corpse.lifetime - corpse.age;
  if (remaining <= 0) return;

  const fadeWindow = Math.min(1.8, corpse.lifetime * 0.35);
  const alpha = remaining < fadeWindow ? Math.max(0, remaining / fadeWindow) : 1;

  // 前 0.8 秒内六足不规则抽搐，随后彻底定格
  const twitchFactor = Math.max(0, 1 - corpse.age / 0.82);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(corpse.x, corpse.y);
  ctx.rotate(corpse.angle + Math.PI / 2);
  ctx.scale(corpse.scale, corpse.scale);

  // 1. 暗黄/黄褐色体液渗出污渍（多层不规则液斑）
  ctx.save();
  for (const lobe of corpse.puddleLobes) {
    const grad = ctx.createRadialGradient(
      lobe.x - lobe.rx * 0.2,
      lobe.y - lobe.ry * 0.2,
      2,
      lobe.x,
      lobe.y,
      Math.max(lobe.rx, lobe.ry)
    );
    grad.addColorStop(0, "rgba(182, 148, 46, 0.78)");
    grad.addColorStop(0.55, "rgba(128, 96, 24, 0.72)");
    grad.addColorStop(1, "rgba(68, 46, 10, 0.12)");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(lobe.x, lobe.y, lobe.rx, lobe.ry, lobe.rot, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. 飞溅体液小微粒
  for (const drop of corpse.splatters) {
    ctx.fillStyle = drop.dark
      ? "rgba(86, 56, 14, 0.72)"
      : "rgba(176, 142, 44, 0.78)";
    ctx.beginPath();
    ctx.ellipse(drop.x, drop.y, drop.rx, drop.ry, drop.rot, 0, Math.PI * 2);
    ctx.fill();
  }

  // 体液湿润反光
  ctx.fillStyle = "rgba(255, 244, 198, 0.26)";
  ctx.beginPath();
  ctx.ellipse(-28, 22, 18, 9, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. 拍扁变形的身体与抽搐蜷曲的六足
  ctx.save();
  ctx.scale(1.24, 0.84);

  const twitchPhase = corpse.gaitPhase + (twitchFactor > 0 ? Math.sin(now * 0.045) * 1.4 * twitchFactor : 0);
  const legCurledJitter = twitchFactor > 0 ? Math.sin(now * 0.065) * 2.2 * twitchFactor : 0;

  drawAllLegs(ctx, twitchPhase, 0.35 + twitchFactor * 0.45, legCurledJitter + corpse.seed);
  drawCerci(ctx, now, true);
  drawBodyAndWings(ctx, 0, now, true, corpse.wingSpread);
  drawPronotum(ctx);
  drawHeadAndAntennae(ctx, corpse.seed, 0, true);
  ctx.restore();

  ctx.restore();
}

/**
 * 绘制偏写实的颗粒状蟑螂粑粑（深褐/黑褐色细小微椭圆颗粒）
 */
export function drawPoopPellet(ctx, pellet) {
  const remaining = pellet.lifetime - pellet.age;
  if (remaining <= 0) return;

  const fadeWindow = Math.min(2.2, pellet.lifetime * 0.3);
  const alpha = remaining < fadeWindow ? Math.max(0, remaining / fadeWindow) : 1;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(pellet.x, pellet.y);
  ctx.rotate(pellet.angle);

  // 地面微弱投影
  ctx.fillStyle = "rgba(18, 10, 4, 0.32)";
  ctx.beginPath();
  ctx.ellipse(0.9, 1.1, pellet.rx * 1.05, pellet.ry * 0.95, 0, 0, Math.PI * 2);
  ctx.fill();

  // 颗粒本体（深棕至黑褐立体渐变）
  const grad = ctx.createRadialGradient(
    -pellet.rx * 0.3,
    -pellet.ry * 0.3,
    0.2,
    0,
    0,
    pellet.rx * 1.25
  );
  grad.addColorStop(0, "#4c2c16");
  grad.addColorStop(0.55, "#2b160a");
  grad.addColorStop(1, "#160a04");

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, pellet.rx, pellet.ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // 细微表面暗哑反光点
  ctx.fillStyle = "rgba(210, 172, 132, 0.22)";
  ctx.beginPath();
  ctx.ellipse(-pellet.rx * 0.28, -pellet.ry * 0.25, pellet.rx * 0.35, pellet.ry * 0.25, -0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
