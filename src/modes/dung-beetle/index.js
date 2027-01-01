import { playBallKickSound, playBallPopSound, playShellKnockSound } from "../../audio.js";
import { drawDungBall, drawDungBeetle, drawTrailMark } from "./renderer.js";

function shortestAngleDiff(from, to) {
  let diff = (to - from + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return diff - Math.PI;
}

/**
 * 限速平滑转向：避免大角度瞬移或甩尾
 */
function rotateTowards(current, target, maxStep) {
  const diff = shortestAngleDiff(current, target);
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

let nextBeetleId = 1;

function createBallSpecks() {
  const specks = [];
  const tones = [
    "rgba(24, 12, 4, 0.55)",
    "rgba(96, 62, 26, 0.45)",
    "rgba(36, 18, 6, 0.5)",
    "rgba(128, 92, 42, 0.35)",
  ];
  for (let i = 0; i < 18; i++) {
    specks.push({
      lon: Math.random() * Math.PI * 2,
      lat: (Math.random() - 0.5) * 2.2,
      size: 0.75 + Math.random() * 1.15,
      rot: Math.random() * Math.PI,
      tone: tones[i % tones.length],
    });
  }
  return specks;
}

function createDungBall(x, y, radius) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    radius,
    rollPhase: Math.random() * Math.PI * 2,
    rollDir: 0,
    seed: Math.random() * 100,
    specks: createBallSpecks(),
    free: false,
  };
}

export function createDungBeetleMode() {
  const beetles = [];
  const trails = [];
  let spawnCooldown = 0.8;

  const mouse = {
    x: -9999,
    y: -9999,
    vx: 0,
    vy: 0,
    speed: 0,
    lastTime: 0,
  };

  function baseScale(width, height, userScale) {
    const responsive = Math.max(0.2, Math.min(0.28, Math.min(width, height) / 2600));
    return responsive * userScale;
  }

  function spawnBeetle(width, height, cfg) {
    const edge = Math.floor(Math.random() * 4);
    const offset = 48;
    let x = width * 0.5;
    let y = height * 0.5;
    let moveAngle = 0;

    if (edge === 0) {
      x = Math.random() * width;
      y = -offset;
      moveAngle = Math.PI / 2 + (Math.random() - 0.5) * 0.6;
    } else if (edge === 1) {
      x = width + offset;
      y = Math.random() * height;
      moveAngle = Math.PI + (Math.random() - 0.5) * 0.6;
    } else if (edge === 2) {
      x = Math.random() * width;
      y = height + offset;
      moveAngle = -Math.PI / 2 + (Math.random() - 0.5) * 0.6;
    } else {
      x = -offset;
      y = Math.random() * height;
      moveAngle = (Math.random() - 0.5) * 0.6;
    }

    const scale = baseScale(width, height, cfg.scale);
    const startRadius = Math.max(9, Math.min(13, cfg.maxBallSize * 0.45)) * Math.max(0.7, cfg.scale);
    const ballOffset = 92 * scale + startRadius * 0.85;

    // 倒推：运动方向是 moveAngle，屎壳郎头朝 moveAngle + PI，粪球在 moveAngle 前方
    const ball = createDungBall(
      x + Math.cos(moveAngle) * ballOffset,
      y + Math.sin(moveAngle) * ballOffset,
      startRadius
    );
    ball.rollDir = moveAngle;

    beetles.push({
      id: nextBeetleId++,
      x,
      y,
      vx: 0,
      vy: 0,
      moveAngle,
      targetMoveAngle: moveAngle,
      angle: moveAngle + Math.PI, // 倒推时头部背对推进方向
      speed: 55,
      scale,
      gaitPhase: Math.random() * Math.PI * 2,
      state: "pushing", // "pushing" | "mounting" | "seeking" | "chasing" | "confused" | "flipped" | "exiting"
      stateTimer: 2.0 + Math.random() * 2.5,
      wanderTimer: 2.0 + Math.random() * 2.5,
      struggleFactor: 0,
      trailCooldown: 0.25,
      ball,
      entering: true,
    });
  }

  function addTrail(ball) {
    trails.push({
      x: ball.x + (Math.random() - 0.5) * ball.radius * 0.4,
      y: ball.y + (Math.random() - 0.5) * ball.radius * 0.4,
      angle: ball.rollDir,
      rx: Math.max(2, ball.radius * 0.24),
      ry: Math.max(1.2, ball.radius * 0.12),
      age: 0,
      lifetime: 4.5,
    });
    while (trails.length > 90) {
      trails.shift();
    }
  }

  function popBall(beetle, cfg, world) {
    const ball = beetle.ball;
    if (!ball) return;

    const pelletCount = Math.max(5, Math.min(14, Math.round(ball.radius * 0.42)));
    for (let i = 0; i < pelletCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 75 + Math.random() * 190;
      const dist = Math.random() * ball.radius * 0.5;
      world.addPoop(
        {
          x: ball.x + Math.cos(a) * dist,
          y: ball.y + Math.sin(a) * dist,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          angle: Math.random() * Math.PI,
          rx: 1.7 + Math.random() * 1.15,
          ry: 0.9 + Math.random() * 0.55,
          age: 0,
          lifetime: 14 + Math.random() * 4,
        },
        100
      );
    }

    beetle.ball = null;
    beetle.state = "confused";
    beetle.stateTimer = 0.65;
    beetle.speed = 0;

    if (cfg.soundEnabled) {
      playBallPopSound();
    }
  }

  function findNearestPoop(x, y, world) {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < world.poops.length; i++) {
      const p = world.poops[i];
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  return {
    id: "dungBeetle",
    label: "屎壳郎",

    onMouseMove(x, y, now) {
      if (mouse.lastTime > 0) {
        const dt = Math.max(0.004, (now - mouse.lastTime) / 1000);
        const vx = (x - mouse.x) / dt;
        const vy = (y - mouse.y) / dt;
        mouse.vx = mouse.vx * 0.35 + vx * 0.65;
        mouse.vy = mouse.vy * 0.35 + vy * 0.65;
        mouse.speed = Math.hypot(mouse.vx, mouse.vy);
      }
      mouse.x = x;
      mouse.y = y;
      mouse.lastTime = now;
    },

    hitTest(x, y, cfg) {
      if (!cfg?.enabled) return false;
      for (let i = beetles.length - 1; i >= 0; i--) {
        const b = beetles[i];
        if (b.ball) {
          const rBall = Math.max(18, b.ball.radius + 8) + 16;
          if (Math.hypot(b.ball.x - x, b.ball.y - y) <= rBall) return true;
        }
        const rBeetle = Math.max(24, 96 * b.scale) + 16;
        if (Math.hypot(b.x - x, b.y - y) <= rBeetle) return true;
      }
      return false;
    },

    onMouseClick(x, y, cfg, world) {
      if (!cfg.enabled) return;

      // 优先检测是否点中粪球（戳爆炸散成颗粒粑粑）
      for (let i = beetles.length - 1; i >= 0; i--) {
        const b = beetles[i];
        if (b.ball) {
          const distBall = Math.hypot(b.ball.x - x, b.ball.y - y);
          if (distBall <= Math.max(18, b.ball.radius + 8)) {
            popBall(b, cfg, world);
            return;
          }
        }
      }

      // 其次检测是否点中屎壳郎（硬壳拍不死 -> 弹翻仰面装死）
      for (let i = beetles.length - 1; i >= 0; i--) {
        const b = beetles[i];
        const hitRadius = Math.max(24, 96 * b.scale);
        const dist = Math.hypot(b.x - x, b.y - y);
        if (dist <= hitRadius) {
          const pushA = dist > 2 ? Math.atan2(b.y - y, b.x - x) : Math.random() * Math.PI * 2;
          b.vx = Math.cos(pushA) * 180;
          b.vy = Math.sin(pushA) * 180;
          b.state = "flipped";
          b.stateTimer = 2.4 + Math.random() * 0.9;
          b.struggleFactor = 1.0;
          if (b.ball) {
            b.ball.free = true;
            b.ball.vx += Math.cos(pushA) * 90;
            b.ball.vy += Math.sin(pushA) * 90;
          }
          if (cfg.soundEnabled) {
            playShellKnockSound();
          }
          return;
        }
      }
    },

    clearMess() {
      trails.length = 0;
    },

    update(dt, now, width, height, cfg, world) {
      // 更新淡出拖痕
      for (let i = trails.length - 1; i >= 0; i--) {
        trails[i].age += dt;
        if (trails[i].age >= trails[i].lifetime) {
          trails.splice(i, 1);
        }
      }

      if (!cfg.enabled) {
        beetles.length = 0;
        return;
      }

      // 鼠标速度自然衰减
      if (now - mouse.lastTime > 90) {
        mouse.speed *= Math.exp(-14 * dt);
      }

      // 数量控制
      if (beetles.length > cfg.maxCount) {
        beetles.length = cfg.maxCount;
      } else if (beetles.length < cfg.maxCount) {
        spawnCooldown -= dt;
        if (spawnCooldown <= 0) {
          spawnBeetle(width, height, cfg);
          spawnCooldown = 1.2 + Math.random() * 1.6;
        }
      }

      const targetScale = baseScale(width, height, cfg.scale);
      const maxBallR = cfg.maxBallSize * Math.max(0.75, Math.min(1.4, cfg.scale));

      for (let idx = beetles.length - 1; idx >= 0; idx--) {
        const b = beetles[idx];
        b.scale += (targetScale - b.scale) * Math.min(1, dt * 6);

        // 1. 鼠标快速扫过粪球 -> 踢飞/弹开
        if (b.ball && mouse.speed > 420 && now - mouse.lastTime < 120) {
          const dBall = Math.hypot(b.ball.x - mouse.x, b.ball.y - mouse.y);
          if (dBall < b.ball.radius + 26) {
            const kickSpeed = Math.min(780, Math.max(320, mouse.speed * 0.62));
            const ka = Math.atan2(mouse.vy, mouse.vx);
            b.ball.vx = Math.cos(ka) * kickSpeed;
            b.ball.vy = Math.sin(ka) * kickSpeed;
            b.ball.free = true;
            if (b.state === "pushing" || b.state === "exiting") {
              b.state = "confused";
              b.stateTimer = 0.45;
              b.speed = 0;
            }
            if (cfg.soundEnabled) {
              playBallKickSound();
            }
          }
        }

        // 2. 更新自由滚飞中的粪球物理（惯性 + 撞墙反弹）
        if (b.ball && b.ball.free) {
          const ball = b.ball;
          ball.x += ball.vx * dt;
          ball.y += ball.vy * dt;
          const spd = Math.hypot(ball.vx, ball.vy);
          if (spd > 1) {
            ball.rollDir = Math.atan2(ball.vy, ball.vx);
            ball.rollPhase += (spd * dt) / Math.max(6, ball.radius);
          }

          const margin = ball.radius + 6;
          if (ball.x < margin) {
            ball.x = margin;
            ball.vx = Math.abs(ball.vx) * 0.68;
          } else if (ball.x > width - margin) {
            ball.x = width - margin;
            ball.vx = -Math.abs(ball.vx) * 0.68;
          }
          if (ball.y < margin) {
            ball.y = margin;
            ball.vy = Math.abs(ball.vy) * 0.68;
          } else if (ball.y > height - margin) {
            ball.y = height - margin;
            ball.vy = -Math.abs(ball.vy) * 0.68;
          }

          const friction = Math.exp(-3.2 * dt);
          ball.vx *= friction;
          ball.vy *= friction;
          if (Math.hypot(ball.vx, ball.vy) < 8) {
            ball.vx = 0;
            ball.vy = 0;
          }
        }

        // 3. 屎壳郎状态机
        if (b.state === "flipped") {
          // 弹退惯性
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.vx *= Math.exp(-7 * dt);
          b.vy *= Math.exp(-7 * dt);
          b.x = Math.max(24, Math.min(width - 24, b.x));
          b.y = Math.max(24, Math.min(height - 24, b.y));

          b.stateTimer -= dt;
          // 刚翻过去和快翻身前剧烈挣扎，中间短暂装死不动
          if (b.stateTimer > 1.8) {
            b.struggleFactor = 1.0;
          } else if (b.stateTimer > 0.7) {
            b.struggleFactor = 0.08;
          } else {
            b.struggleFactor = 1.15;
          }

          if (b.stateTimer <= 0) {
            b.state = b.ball ? "chasing" : "seeking";
            b.struggleFactor = 0;
          }
          continue;
        }

        if (b.state === "confused") {
          b.stateTimer -= dt;
          if (b.stateTimer <= 0) {
            b.state = b.ball ? "chasing" : "seeking";
          }
          continue;
        }

        // 追回被踢飞的粪球（正向快走，限速平滑转向）
        if (b.state === "chasing") {
          if (!b.ball) {
            b.state = "seeking";
            continue;
          }
          const dx = b.ball.x - b.x;
          const dy = b.ball.y - b.y;
          const dist = Math.hypot(dx, dy);
          const targetA = Math.atan2(dy, dx);
          b.angle = rotateTowards(b.angle, targetA, 4.8 * dt);

          const align = Math.max(0.3, Math.cos(Math.abs(shortestAngleDiff(b.angle, targetA)) * 0.7));
          b.speed = 132 * align;
          b.x += Math.cos(b.angle) * b.speed * dt;
          b.y += Math.sin(b.angle) * b.speed * dt;
          b.gaitPhase += dt * b.speed * 0.14;

          const attachDist = 86 * b.scale + b.ball.radius * 0.85;
          if (dist <= attachDist + 10) {
            b.ball.free = false;
            b.ball.vx = 0;
            b.ball.vy = 0;
            // 不瞬移 180°，平滑转身准备倒推
            b.moveAngle = targetA;
            b.targetMoveAngle = targetA;
            b.state = "mounting";
            b.stateTimer = 0.55;
          }
          continue;
        }

        // 平滑转身就位（从正向面对粪球优雅转成背对粪球倒推）
        if (b.state === "mounting") {
          if (!b.ball) {
            b.state = "seeking";
            continue;
          }
          const ball = b.ball;
          const attachDist = 86 * b.scale + ball.radius * 0.85;
          const idealX = ball.x - Math.cos(b.moveAngle) * attachDist;
          const idealY = ball.y - Math.sin(b.moveAngle) * attachDist;
          b.x += (idealX - b.x) * Math.min(1, dt * 7);
          b.y += (idealY - b.y) * Math.min(1, dt * 7);

          const desiredAngle = b.moveAngle + Math.PI;
          b.angle = rotateTowards(b.angle, desiredAngle, 6.2 * dt);
          b.gaitPhase += dt * 11;
          b.stateTimer -= dt;

          const remainingAngle = Math.abs(shortestAngleDiff(b.angle, desiredAngle));
          if (remainingAngle < 0.08 || b.stateTimer <= 0) {
            b.angle = desiredAngle;
            b.state = ball.radius >= maxBallR ? "exiting" : "pushing";
          }
          continue;
        }

        // 没球时主动寻找蟑螂粑粑搓新球
        if (b.state === "seeking") {
          let targetX = width * 0.5;
          let targetY = height * 0.5;
          const poopIdx = cfg.eatCockroachPoop ? findNearestPoop(b.x, b.y, world) : -1;

          if (poopIdx !== -1) {
            targetX = world.poops[poopIdx].x;
            targetY = world.poops[poopIdx].y;
          } else {
            b.wanderTimer -= dt;
            if (b.wanderTimer <= 0) {
              b.targetMoveAngle = b.angle + (Math.random() - 0.5) * 1.4;
              b.wanderTimer = 1.8 + Math.random() * 2.2;
            }
            targetX = b.x + Math.cos(b.targetMoveAngle) * 140;
            targetY = b.y + Math.sin(b.targetMoveAngle) * 140;
          }

          const dx = targetX - b.x;
          const dy = targetY - b.y;
          const dist = Math.hypot(dx, dy);
          const targetA = Math.atan2(dy, dx);
          b.angle = rotateTowards(b.angle, targetA, 3.8 * dt);

          const align = Math.max(0.35, Math.cos(Math.abs(shortestAngleDiff(b.angle, targetA)) * 0.7));
          b.speed = 92 * align;
          b.x += Math.cos(b.angle) * b.speed * dt;
          b.y += Math.sin(b.angle) * b.speed * dt;
          b.gaitPhase += dt * b.speed * 0.14;

          // 边界兜底
          b.x = Math.max(36, Math.min(width - 36, b.x));
          b.y = Math.max(36, Math.min(height - 36, b.y));

          // 碰到粑粑或搜刮够久 -> 顺势搓出新粪球并平滑转身倒推
          if (poopIdx !== -1 && dist < 24) {
            world.poops.splice(poopIdx, 1);
            const r = Math.max(8, 10 * Math.max(0.7, cfg.scale));
            const attachDist = 86 * b.scale + r * 0.85;
            b.moveAngle = b.angle;
            b.targetMoveAngle = b.angle;
            b.ball = createDungBall(
              b.x + Math.cos(b.angle) * attachDist * 0.5,
              b.y + Math.sin(b.angle) * attachDist * 0.5,
              r
            );
            b.state = "mounting";
            b.stateTimer = 0.55;
          } else if (poopIdx === -1 && b.wanderTimer < 0.25 && Math.random() < dt * 0.7) {
            const r = Math.max(8, 9.5 * Math.max(0.7, cfg.scale));
            const attachDist = 86 * b.scale + r * 0.85;
            b.moveAngle = b.angle;
            b.targetMoveAngle = b.angle;
            b.ball = createDungBall(
              b.x + Math.cos(b.angle) * attachDist * 0.5,
              b.y + Math.sin(b.angle) * attachDist * 0.5,
              r
            );
            b.state = "mounting";
            b.stateTimer = 0.55;
          }
          continue;
        }

        // 4. 经典倒推粪球（pushing / exiting）
        if (!b.ball) {
          b.state = "seeking";
          continue;
        }

        const ball = b.ball;
        if (b.entering && b.x > 70 && b.x < width - 70 && b.y > 70 && b.y < height - 70) {
          b.entering = false;
        }

        if (b.state === "pushing") {
          // 优先朝向最近的蟑螂粑粑滚过去吃掉
          const poopIdx = cfg.eatCockroachPoop ? findNearestPoop(ball.x, ball.y, world) : -1;
          if (poopIdx !== -1 && !b.entering) {
            const p = world.poops[poopIdx];
            b.targetMoveAngle = Math.atan2(p.y - ball.y, p.x - ball.x);
          } else {
            b.wanderTimer -= dt;
            if (b.wanderTimer <= 0) {
              b.targetMoveAngle = b.moveAngle + (Math.random() - 0.5) * 1.1;
              b.wanderTimer = 2.2 + Math.random() * 2.6;
            }
          }

          // 边缘平滑渐进转向（避免边界抖动）
          if (!b.entering) {
            const margin = 115;
            let sx = 0;
            let sy = 0;
            if (ball.x < margin) sx += (margin - ball.x) / margin;
            if (ball.x > width - margin) sx -= (ball.x - (width - margin)) / margin;
            if (ball.y < margin) sy += (margin - ball.y) / margin;
            if (ball.y > height - margin) sy -= (ball.y - (height - margin)) / margin;
            if (sx !== 0 || sy !== 0) {
              const safeA = Math.atan2(sy, sx);
              const weight = Math.min(1, Math.hypot(sx, sy));
              const diffSafe = shortestAngleDiff(b.targetMoveAngle, safeA);
              b.targetMoveAngle += diffSafe * weight;
            }
          }

          // 单开时也会缓慢沾灰微幅变大
          if (!cfg.eatCockroachPoop || world.poops.length === 0) {
            ball.radius = Math.min(maxBallR, ball.radius + dt * 0.22);
          }

          // 检查滚满 -> 平滑转向最近边缘推球离场（不再瞬移角度）
          if (ball.radius >= maxBallR - 0.2) {
            b.state = "exiting";
            const dLeft = ball.x;
            const dRight = width - ball.x;
            const dTop = ball.y;
            const dBottom = height - ball.y;
            const minD = Math.min(dLeft, dRight, dTop, dBottom);
            if (minD === dLeft) b.targetMoveAngle = Math.PI;
            else if (minD === dRight) b.targetMoveAngle = 0;
            else if (minD === dTop) b.targetMoveAngle = -Math.PI / 2;
            else b.targetMoveAngle = Math.PI / 2;
          }
        }

        // 限速平滑转向：球越大转弯越沉稳，急转时自动减速原地绕球转
        const sizeRatio = Math.min(1, ball.radius / Math.max(16, maxBallR));
        const maxTurnRate = 2.1 - sizeRatio * 0.75; // 1.35 ~ 2.1 rad/s
        const turnDiff = shortestAngleDiff(b.moveAngle, b.targetMoveAngle);
        b.moveAngle = rotateTowards(b.moveAngle, b.targetMoveAngle, maxTurnRate * dt);

        // 急转时减速，对准后再顺畅加速推进
        const turnSlowdown = Math.max(0.22, Math.cos(Math.min(Math.PI * 0.5, Math.abs(turnDiff) * 0.85)));
        const baseSpeed = b.state === "exiting" ? 66 : 74 - sizeRatio * 24;
        const targetSpeed = baseSpeed * turnSlowdown;
        b.speed += (targetSpeed - b.speed) * Math.min(1, dt * 6);

        // 推进粪球 + 屎壳郎倒退紧跟其后
        ball.x += Math.cos(b.moveAngle) * b.speed * dt;
        ball.y += Math.sin(b.moveAngle) * b.speed * dt;
        ball.rollDir = b.moveAngle;
        ball.rollPhase += (b.speed * dt) / Math.max(6, ball.radius);

        const attachDist = 86 * b.scale + ball.radius * 0.85;
        b.x = ball.x - Math.cos(b.moveAngle) * attachDist;
        b.y = ball.y - Math.sin(b.moveAngle) * attachDist;
        // 身体朝向略带惯性地跟随推进方向，转向更自然
        b.angle = rotateTowards(b.angle, b.moveAngle + Math.PI, 4.5 * dt);
        // 即使原地绕球转向时，腿也在倒腾
        const legDrive = Math.max(b.speed, Math.abs(turnDiff) > 0.08 ? 42 : 0);
        b.gaitPhase += dt * legDrive * 0.17;

        // 滚过蟑螂粑粑时自动粘到粪球上变大
        if (cfg.eatCockroachPoop && b.state === "pushing") {
          for (let i = world.poops.length - 1; i >= 0; i--) {
            const p = world.poops[i];
            if (Math.hypot(p.x - ball.x, p.y - ball.y) <= ball.radius + 10) {
              world.poops.splice(i, 1);
              ball.radius = Math.min(maxBallR, ball.radius + 1.85);
            }
          }
        }

        // 偶尔留下极淡拖痕
        b.trailCooldown -= dt;
        if (b.trailCooldown <= 0) {
          addTrail(ball);
          b.trailCooldown = 0.28 + Math.random() * 0.18;
        }

        // 运满出屏后移除，稍后自动补充新屎壳郎
        if (
          b.state === "exiting" &&
          (b.x < -90 || b.x > width + 90 || b.y < -90 || b.y > height + 90)
        ) {
          beetles.splice(idx, 1);
        }
      }
    },

    render(ctx, now) {
      for (const mark of trails) {
        drawTrailMark(ctx, mark);
      }
      for (const b of beetles) {
        if (b.ball) {
          drawDungBall(ctx, b.ball);
        }
      }
      for (const b of beetles) {
        drawDungBeetle(ctx, b, now);
      }
    },
  };
}
