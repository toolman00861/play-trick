/**
 * 写实屎壳郎（蜣螂）与粪球 2D Canvas 渲染器
 * 坐标系：头部朝 -Y，尾部朝 +Y
 */

export function drawTrailMark(ctx, mark) {
  const remaining = mark.lifetime - mark.age;
  if (remaining <= 0) return;
  const alpha = Math.min(1, remaining / Math.min(2.0, mark.lifetime)) * 0.24;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(mark.x, mark.y);
  ctx.rotate(mark.angle);
  ctx.fillStyle = "#3a220d";
  ctx.beginPath();
  ctx.ellipse(0, 0, mark.rx, mark.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawDungBall(ctx, ball) {
  if (!ball || ball.radius <= 1) return;

  const r = ball.radius;
  ctx.save();
  ctx.translate(ball.x, ball.y);

  // 1. 地面接触投影
  ctx.save();
  ctx.fillStyle = "rgba(18, 10, 3, 0.34)";
  ctx.beginPath();
  ctx.ellipse(r * 0.16, r * 0.22, r * 1.04, r * 0.88, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. 不规则微凸球体剪裁轮廓
  ctx.save();
  ctx.rotate(ball.rollDir);
  ctx.beginPath();
  const lobes = 14;
  for (let i = 0; i <= lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const wobble =
      1 +
      Math.sin(a * 3 + ball.seed) * 0.045 +
      Math.cos(a * 5 - ball.seed * 1.7) * 0.035;
    const px = Math.cos(a) * r * wobble;
    const py = Math.sin(a) * r * wobble;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.clip();

  // 基础球面明暗渐变（固定顶左受光）
  ctx.rotate(-ball.rollDir);
  const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.32, r * 0.1, 0, 0, r * 1.15);
  grad.addColorStop(0, "#664320");
  grad.addColorStop(0.45, "#422710");
  grad.addColorStop(0.82, "#261407");
  grad.addColorStop(1, "#140903");
  ctx.fillStyle = grad;
  ctx.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4);

  // 3. 随滚动位移的球面颗粒/纤维纹理（伪球面投影）
  ctx.save();
  ctx.rotate(ball.rollDir);
  for (const speck of ball.specks) {
    // 将经度按 rollPhase 滚动
    const lon = (speck.lon + ball.rollPhase) % (Math.PI * 2);
    const cosLon = Math.cos(lon);
    if (cosLon < -0.15) continue; // 背面不绘制

    const sx = Math.sin(lon) * Math.cos(speck.lat) * r * 0.88;
    const sy = Math.sin(speck.lat) * r * 0.88;
    const perspective = Math.max(0.25, cosLon);

    ctx.fillStyle = speck.tone;
    ctx.beginPath();
    ctx.ellipse(
      sx,
      sy,
      speck.size * r * 0.14 * perspective,
      speck.size * r * 0.1,
      speck.rot,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.restore();

  // 4. 球面顶部暗哑湿润微高光
  ctx.fillStyle = "rgba(214, 178, 128, 0.14)";
  ctx.beginPath();
  ctx.ellipse(-r * 0.28, -r * 0.3, r * 0.34, r * 0.22, -0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

function drawBeetleLeg(ctx, points, widths, serrated, side) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    ctx.strokeStyle = i === 0 ? "#17141a" : "#241d22";
    ctx.lineWidth = widths[i];
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // 前足铲状外缘锯齿（蜣螂特征）
    if (serrated && i === 1) {
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const a = Math.atan2(dy, dx);
      ctx.strokeStyle = "#120f14";
      ctx.lineWidth = 2.4;
      for (let t = 0.25; t <= 0.85; t += 0.3) {
        const sx = p1.x + dx * t;
        const sy = p1.y + dy * t;
        const toothA = a + side * 0.95;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(toothA) * 7.5, sy + Math.sin(toothA) * 7.5);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function drawBeetleLegs(ctx, gaitPhase, speedFactor, pushing, flipped, wiggle) {
  const stride = Math.min(1, speedFactor) * 18;

  for (const side of [-1, 1]) {
    if (flipped) {
      // 翻肚皮：六足向内蜷曲并挣扎抽动
      const tw = Math.sin(wiggle * 1.4 + side * 1.8) * 10;
      const tw2 = Math.cos(wiggle * 1.7 - side) * 11;
      drawBeetleLeg(
        ctx,
        [
          { x: side * 20, y: -32 },
          { x: side * (46 + tw * 0.3), y: -52 + tw * 0.4 },
          { x: side * (34 + tw * 0.6), y: -26 + tw * 0.5 },
        ],
        [7.5, 5.2],
        true,
        side
      );
      drawBeetleLeg(
        ctx,
        [
          { x: side * 24, y: 2 },
          { x: side * (56 + tw2 * 0.3), y: 8 + tw2 * 0.4 },
          { x: side * (38 + tw2 * 0.6), y: 24 + tw2 * 0.4 },
        ],
        [7.5, 4.8],
        false,
        side
      );
      drawBeetleLeg(
        ctx,
        [
          { x: side * 22, y: 36 },
          { x: side * (54 + tw * 0.4), y: 58 - tw * 0.4 },
          { x: side * (32 + tw * 0.5), y: 68 - tw * 0.5 },
        ],
        [8.0, 4.8],
        false,
        side
      );
      continue;
    }

    // 前足（宽大铲状）
    const fp = gaitPhase + (side === -1 ? 0 : Math.PI);
    const fSwing = Math.sin(fp) * stride;
    drawBeetleLeg(
      ctx,
      [
        { x: side * 24, y: -34 },
        { x: side * 52, y: -58 + fSwing * 0.55 },
        { x: side * 66, y: -88 + fSwing * 0.95 },
      ],
      [8.5, 6.2],
      true,
      side
    );

    // 中足
    const mp = gaitPhase + (side === -1 ? Math.PI : 0);
    const mSwing = Math.sin(mp) * stride;
    drawBeetleLeg(
      ctx,
      [
        { x: side * 28, y: 4 },
        { x: side * 62, y: 12 + mSwing * 0.5 },
        { x: side * 78, y: 34 + mSwing * 0.95 },
      ],
      [8.0, 5.0],
      false,
      side
    );

    // 后足：推球时明显向后伸出蹬住粪球
    const rp = gaitPhase + (side === -1 ? 0 : Math.PI);
    const rSwing = Math.sin(rp) * stride;
    if (pushing) {
      drawBeetleLeg(
        ctx,
        [
          { x: side * 24, y: 38 },
          { x: side * 50, y: 78 + rSwing * 0.45 },
          { x: side * 36, y: 118 + rSwing * 0.7 },
        ],
        [8.5, 5.4],
        false,
        side
      );
    } else {
      drawBeetleLeg(
        ctx,
        [
          { x: side * 24, y: 38 },
          { x: side * 58, y: 66 + rSwing * 0.5 },
          { x: side * 72, y: 102 + rSwing * 0.95 },
        ],
        [8.5, 5.2],
        false,
        side
      );
    }
  }
}

function drawDorsalShell(ctx) {
  // 地面投影
  ctx.save();
  ctx.fillStyle = "rgba(12, 10, 14, 0.28)";
  ctx.beginPath();
  ctx.ellipse(5, 10, 48, 72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 鞘翅（金属黑蓝/深古铜硬壳）
  const elytraGrad = ctx.createRadialGradient(-14, 10, 8, 0, 26, 74);
  elytraGrad.addColorStop(0, "#3b3e52");
  elytraGrad.addColorStop(0.42, "#1f202c");
  elytraGrad.addColorStop(0.82, "#111118");
  elytraGrad.addColorStop(1, "#08080c");

  ctx.fillStyle = elytraGrad;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.bezierCurveTo(44, -12, 52, 34, 38, 66);
  ctx.bezierCurveTo(26, 84, -26, 84, -38, 66);
  ctx.bezierCurveTo(-52, 34, -44, -12, 0, -14);
  ctx.closePath();
  ctx.fill();

  // 中缝 + 纵向鞘翅刻纹
  ctx.strokeStyle = "rgba(5, 5, 8, 0.72)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(0, 78);
  ctx.stroke();

  ctx.strokeStyle = "rgba(10, 10, 16, 0.45)";
  ctx.lineWidth = 1;
  for (const side of [-1, 1]) {
    for (let k = 1; k <= 4; k++) {
      const ox = side * k * 9.5;
      ctx.beginPath();
      ctx.moveTo(ox * 0.75, -8);
      ctx.quadraticCurveTo(ox * 1.15, 32, ox * 0.62, 72 - k * 3);
      ctx.stroke();
    }
  }

  // 鞘翅金属弧形高光
  const sheen = ctx.createLinearGradient(-28, -4, 6, 56);
  sheen.addColorStop(0, "rgba(182, 200, 232, 0.34)");
  sheen.addColorStop(0.45, "rgba(166, 148, 126, 0.12)");
  sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.ellipse(-18, 26, 13, 34, -0.18, 0, Math.PI * 2);
  ctx.fill();

  // 前胸背板（厚实圆拱形）
  const proGrad = ctx.createRadialGradient(-10, -42, 6, 0, -34, 48);
  proGrad.addColorStop(0, "#46424c");
  proGrad.addColorStop(0.5, "#232028");
  proGrad.addColorStop(1, "#0d0c10");

  ctx.fillStyle = proGrad;
  ctx.beginPath();
  ctx.moveTo(0, -64);
  ctx.bezierCurveTo(36, -64, 48, -38, 42, -14);
  ctx.bezierCurveTo(28, -6, -28, -6, -42, -14);
  ctx.bezierCurveTo(-48, -38, -36, -64, 0, -64);
  ctx.closePath();
  ctx.fill();

  // 背板金属高光
  ctx.fillStyle = "rgba(210, 222, 245, 0.28)";
  ctx.beginPath();
  ctx.ellipse(-14, -44, 12, 7, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // 铲状头盾（唇基）+ 雄性小角
  ctx.fillStyle = "#16141a";
  ctx.beginPath();
  ctx.moveTo(-22, -60);
  ctx.quadraticCurveTo(-24, -78, -10, -84);
  ctx.lineTo(-4, -80);
  ctx.lineTo(0, -86);
  ctx.lineTo(4, -80);
  ctx.lineTo(10, -84);
  ctx.quadraticCurveTo(24, -78, 22, -60);
  ctx.closePath();
  ctx.fill();

  // 头部小角（略微上翘金属反光）
  ctx.strokeStyle = "#3a3846";
  ctx.lineWidth = 4.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, -62);
  ctx.lineTo(0, -79);
  ctx.stroke();

  // 一对鳃片状短触角
  ctx.strokeStyle = "#3d2a1c";
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 16, -66);
    ctx.quadraticCurveTo(side * 30, -74, side * 34, -84);
    ctx.stroke();
    ctx.fillStyle = "#5c3c22";
    ctx.beginPath();
    ctx.ellipse(side * 35, -86, 4.2, 2.6, side * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFlippedBelly(ctx) {
  // 仰面底壳（暗褐分节腹板）
  const grad = ctx.createRadialGradient(0, 6, 8, 0, 6, 68);
  grad.addColorStop(0, "#3a2b24");
  grad.addColorStop(0.65, "#201714");
  grad.addColorStop(1, "#0d0908");

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 8, 40, 68, 0, 0, Math.PI * 2);
  ctx.fill();

  // 腹部分节纹
  ctx.strokeStyle = "rgba(10, 6, 4, 0.55)";
  ctx.lineWidth = 1.4;
  for (let y = -18; y <= 54; y += 14) {
    ctx.beginPath();
    ctx.moveTo(-30, y);
    ctx.quadraticCurveTo(0, y + 6, 30, y);
    ctx.stroke();
  }
}

export function drawDungBeetle(ctx, beetle, now) {
  ctx.save();
  ctx.translate(beetle.x, beetle.y);

  // 翻肚时轻微左右晃动（挣扎感）
  const wobble =
    beetle.state === "flipped"
      ? Math.sin(now * 0.03 + beetle.id) * 0.12 * beetle.struggleFactor
      : 0;

  ctx.rotate(beetle.angle + Math.PI / 2 + wobble);
  ctx.scale(beetle.scale, beetle.scale);

  const speedFactor = Math.min(1, beetle.speed / 120);
  const flipped = beetle.state === "flipped";
  const pushing = beetle.state === "pushing" || beetle.state === "exiting";

  if (flipped) {
    drawFlippedBelly(ctx);
    drawBeetleLegs(ctx, beetle.gaitPhase, 0, false, true, now * 0.028 * beetle.struggleFactor + beetle.id);
  } else {
    drawBeetleLegs(ctx, beetle.gaitPhase, speedFactor, pushing, false, 0);
    drawDorsalShell(ctx);
  }

  ctx.restore();
}
