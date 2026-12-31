import { playSquashSound } from "../../audio.js";
import { drawLiveRoach, drawPoopPellet, drawSquashedCorpse } from "./renderer.js";

function shortestAngleDiff(from, to) {
  let diff = (to - from + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return diff - Math.PI;
}

let nextId = 1;

function createSquashGeometry() {
  const puddleLobes = [];
  const lobeCount = 5 + Math.floor(Math.random() * 3);
  for (let i = 0; i < lobeCount; i++) {
    const a = (i / lobeCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
    const dist = 16 + Math.random() * 44;
    puddleLobes.push({
      x: Math.cos(a) * dist,
      y: Math.sin(a) * dist + 14,
      rx: 26 + Math.random() * 38,
      ry: 18 + Math.random() * 30,
      rot: Math.random() * Math.PI,
    });
  }

  const splatters = [];
  const dropCount = 8 + Math.floor(Math.random() * 7);
  for (let i = 0; i < dropCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const dist = 68 + Math.random() * 88;
    splatters.push({
      x: Math.cos(a) * dist,
      y: Math.sin(a) * dist + 10,
      rx: 3 + Math.random() * 7.5,
      ry: 2 + Math.random() * 5,
      rot: a,
      dark: Math.random() < 0.35,
    });
  }

  return {
    puddleLobes,
    splatters,
    wingSpread: 0.22 + Math.random() * 0.26,
    seed: Math.random() * 100,
  };
}

export function createCockroachMode() {
  const roaches = [];
  const corpses = [];
  const poops = [];
  let spawnCooldown = 0.4;

  const pointer = {
    x: -9999,
    y: -9999,
    active: false,
    lastMoveTime: 0,
  };

  function baseScale(width, height, userScale) {
    const responsive = Math.max(0.16, Math.min(0.23, Math.min(width, height) / 3200));
    return responsive * userScale;
  }

  function spawnRoach(width, height, cfg) {
    const edge = Math.floor(Math.random() * 4);
    const offset = 36;
    let x = width * 0.5;
    let y = height * 0.5;
    let angle = 0;

    if (edge === 0) {
      x = Math.random() * width;
      y = -offset;
      angle = Math.PI / 2 + (Math.random() - 0.5) * 0.9;
    } else if (edge === 1) {
      x = width + offset;
      y = Math.random() * height;
      angle = Math.PI + (Math.random() - 0.5) * 0.9;
    } else if (edge === 2) {
      x = Math.random() * width;
      y = height + offset;
      angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.9;
    } else {
      x = -offset;
      y = Math.random() * height;
      angle = (Math.random() - 0.5) * 0.9;
    }

    const scale = baseScale(width, height, cfg.scale);
    roaches.push({
      id: nextId++,
      x,
      y,
      angle,
      targetAngle: angle,
      speed: 140 + Math.random() * 100,
      targetSpeed: 130 + Math.random() * 90,
      scale,
      gaitPhase: Math.random() * Math.PI * 2,
      antennaPhase: Math.random() * Math.PI * 2,
      wingFlutter: 0,
      panicTimer: 0,
      aiState: "explore",
      aiTimer: 1.2 + Math.random() * 1.8,
      turnSpeed: 5.5,
      poopTimer: cfg.poopIntervalSec * (0.55 + Math.random() * 0.9),
      entering: true,
    });
  }

  function dropPoop(roach, cfg) {
    const count = 1 + (Math.random() < 0.45 ? 1 : 0) + (Math.random() < 0.16 ? 1 : 0);
    // 尾部朝向为 angle + PI
    const tailAngle = roach.angle + Math.PI;
    const tailDist = 148 * roach.scale;

    for (let i = 0; i < count; i++) {
      const spreadA = tailAngle + (Math.random() - 0.5) * 0.65;
      const spreadD = tailDist + (Math.random() - 0.3) * 14 * roach.scale;
      const sizeBoost = Math.max(0.65, Math.min(1.4, cfg.scale));
      poops.push({
        x: roach.x + Math.cos(spreadA) * spreadD,
        y: roach.y + Math.sin(spreadA) * spreadD,
        angle: Math.random() * Math.PI,
        rx: (1.45 + Math.random() * 0.95) * sizeBoost,
        ry: (0.75 + Math.random() * 0.42) * sizeBoost,
        age: 0,
        lifetime: cfg.poopLifetimeSec * (0.9 + Math.random() * 0.2),
      });
    }

    while (poops.length > cfg.maxPoops) {
      poops.shift();
    }
  }

  function squashRoach(index, cfg) {
    const roach = roaches[index];
    if (!roach) return;
    roaches.splice(index, 1);

    const geom = createSquashGeometry();
    corpses.push({
      x: roach.x,
      y: roach.y,
      angle: roach.angle,
      scale: roach.scale,
      gaitPhase: roach.gaitPhase,
      age: 0,
      lifetime: cfg.corpseLifetimeSec,
      ...geom,
    });

    while (corpses.length > cfg.maxCorpses) {
      corpses.shift();
    }

    if (cfg.soundEnabled) {
      playSquashSound();
    }
  }

  return {
    id: "cockroach",
    label: "蟑螂",

    onMouseMove(x, y, now) {
      pointer.x = x;
      pointer.y = y;
      pointer.active = true;
      pointer.lastMoveTime = now;
    },

    onMouseClick(x, y, cfg) {
      if (!cfg.enabled) return;

      // 找到点击命中的最近蟑螂（从顶层优先）
      let bestIndex = -1;
      let bestDist = Infinity;

      for (let i = roaches.length - 1; i >= 0; i--) {
        const r = roaches[i];
        const hitRadius = Math.max(24, 145 * r.scale);
        const dist = Math.hypot(r.x - x, r.y - y);
        if (dist <= hitRadius && dist < bestDist) {
          bestDist = dist;
          bestIndex = i;
        }
      }

      if (bestIndex !== -1) {
        squashRoach(bestIndex, cfg);

        // 附近其他蟑螂受到惊吓并加速四散
        for (const r of roaches) {
          const dx = r.x - x;
          const dy = r.y - y;
          const dist = Math.hypot(dx, dy);
          if (dist < 280) {
            r.targetAngle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.5;
            r.targetSpeed = 640 + Math.random() * 140;
            r.speed = Math.max(r.speed, 400);
            r.turnSpeed = 18;
            r.panicTimer = 0.85;
            r.wingFlutter = 0.9;
          }
        }
      }
    },

    clearMess() {
      corpses.length = 0;
      poops.length = 0;
    },

    update(dt, now, width, height, cfg) {
      // 更新粑粑与尸体生命周期（即便关闭开关，残留也会自然淡出）
      for (let i = poops.length - 1; i >= 0; i--) {
        poops[i].age += dt;
        // 若用户调小了停留时间，平滑按新上限截断
        if (poops[i].lifetime > cfg.poopLifetimeSec * 1.2) {
          poops[i].lifetime = cfg.poopLifetimeSec;
        }
        if (poops[i].age >= poops[i].lifetime) {
          poops.splice(i, 1);
        }
      }
      while (poops.length > cfg.maxPoops) {
        poops.shift();
      }

      for (let i = corpses.length - 1; i >= 0; i--) {
        corpses[i].age += dt;
        if (corpses[i].lifetime > cfg.corpseLifetimeSec) {
          corpses[i].lifetime = cfg.corpseLifetimeSec;
        }
        if (corpses[i].age >= corpses[i].lifetime) {
          corpses.splice(i, 1);
        }
      }
      while (corpses.length > cfg.maxCorpses) {
        corpses.shift();
      }

      if (!cfg.enabled) {
        roaches.length = 0;
        return;
      }

      // 控制桌面最多蟑螂数量
      if (roaches.length > cfg.maxCount) {
        roaches.length = cfg.maxCount;
      } else if (roaches.length < cfg.maxCount) {
        spawnCooldown -= dt;
        if (spawnCooldown <= 0) {
          spawnRoach(width, height, cfg);
          spawnCooldown = roaches.length < 2 ? 0.5 : 1.1 + Math.random() * 1.4;
        }
      }

      const targetScale = baseScale(width, height, cfg.scale);
      const pointerRecent = pointer.active && now - pointer.lastMoveTime < 2200;

      for (const roach of roaches) {
        roach.scale += (targetScale - roach.scale) * Math.min(1, dt * 6);

        const speedNorm = roach.speed / 380;
        roach.antennaPhase += dt * (4.2 + speedNorm * 6.5);

        if (roach.wingFlutter > 0) {
          roach.wingFlutter = Math.max(0, roach.wingFlutter - dt * 2.4);
        }

        // 1. 鼠标靠近驱赶
        if (pointerRecent) {
          const dx = roach.x - pointer.x;
          const dy = roach.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          const fearRadius = Math.max(125, 290 * roach.scale);

          if (dist < fearRadius) {
            const fleeAngle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.35;
            roach.targetAngle = fleeAngle;
            roach.targetSpeed = 480 + (1 - dist / fearRadius) * 270;
            roach.turnSpeed = 16;
            roach.panicTimer = Math.max(roach.panicTimer, 0.55);
            if (dist < fearRadius * 0.45 && roach.wingFlutter < 0.2) {
              roach.wingFlutter = 0.65;
            }
          }
        }

        // 2. 受惊计时器 vs 自主探索状态机
        if (roach.panicTimer > 0) {
          roach.panicTimer -= dt;
          if (roach.panicTimer <= 0) {
            roach.aiState = "pause";
            roach.aiTimer = 0.5 + Math.random() * 1.0;
            roach.targetSpeed = 0;
          }
        } else {
          roach.aiTimer -= dt;
          if (roach.aiTimer <= 0) {
            const r = Math.random();
            if (roach.aiState === "pause") {
              if (r < 0.65) {
                roach.aiState = "explore";
                roach.aiTimer = 1.2 + Math.random() * 2.2;
                roach.targetSpeed = 95 + Math.random() * 85;
                roach.targetAngle = roach.angle + (Math.random() - 0.5) * 1.8;
                roach.turnSpeed = 5.5;
              } else {
                roach.aiState = "burst";
                roach.aiTimer = 0.45 + Math.random() * 0.65;
                roach.targetSpeed = 340 + Math.random() * 160;
                roach.targetAngle = roach.angle + (Math.random() - 0.5) * 1.4;
                roach.turnSpeed = 10;
              }
            } else {
              if (r < 0.52) {
                roach.aiState = "pause";
                roach.aiTimer = 0.6 + Math.random() * 1.6;
                roach.targetSpeed = 0;
              } else if (r < 0.85) {
                roach.aiState = "explore";
                roach.aiTimer = 1.0 + Math.random() * 2.0;
                roach.targetSpeed = 100 + Math.random() * 90;
                roach.targetAngle = roach.angle + (Math.random() - 0.5) * 1.6;
                roach.turnSpeed = 5.5;
              } else {
                roach.aiState = "burst";
                roach.aiTimer = 0.4 + Math.random() * 0.6;
                roach.targetSpeed = 360 + Math.random() * 140;
                roach.targetAngle = roach.angle + (Math.random() - 0.5) * 1.2;
                roach.turnSpeed = 9.5;
              }
            }
          } else if (roach.aiState === "explore") {
            roach.targetAngle += Math.sin(now * 0.003 + roach.id) * 0.45 * dt;
          }
        }

        // 3. 边缘避让（入场后启用）
        const edgeMargin = 80;
        if (
          roach.entering &&
          roach.x > edgeMargin &&
          roach.x < width - edgeMargin &&
          roach.y > edgeMargin &&
          roach.y < height - edgeMargin
        ) {
          roach.entering = false;
        }

        if (!roach.entering) {
          let steerX = 0;
          let steerY = 0;
          if (roach.x < edgeMargin) steerX += (edgeMargin - roach.x) / edgeMargin;
          if (roach.x > width - edgeMargin) steerX -= (roach.x - (width - edgeMargin)) / edgeMargin;
          if (roach.y < edgeMargin) steerY += (edgeMargin - roach.y) / edgeMargin;
          if (roach.y > height - edgeMargin) steerY -= (roach.y - (height - edgeMargin)) / edgeMargin;

          if (steerX !== 0 || steerY !== 0) {
            const safeAngle = Math.atan2(steerY, steerX);
            const edgeDiff = shortestAngleDiff(roach.targetAngle, safeAngle);
            roach.targetAngle += edgeDiff * Math.min(1, dt * 8);
            roach.turnSpeed = Math.max(roach.turnSpeed, 11);
          }
        }

        // 4. 更新朝向、速度、位置与三角步态
        const angleDiff = shortestAngleDiff(roach.angle, roach.targetAngle);
        roach.angle += angleDiff * Math.min(1, dt * roach.turnSpeed);

        const accel = roach.targetSpeed > roach.speed ? 12 : 7;
        roach.speed += (roach.targetSpeed - roach.speed) * Math.min(1, dt * accel);

        roach.x += Math.cos(roach.angle) * roach.speed * dt;
        roach.y += Math.sin(roach.angle) * roach.speed * dt;

        if (!roach.entering) {
          const hardMargin = 24;
          roach.x = Math.max(hardMargin, Math.min(width - hardMargin, roach.x));
          roach.y = Math.max(hardMargin, Math.min(height - hardMargin, roach.y));
        }

        if (roach.speed > 4) {
          roach.gaitPhase += dt * (roach.speed * 0.145);
        }

        // 5. 定时拉颗粒状粑粑（入场后才拉）
        if (!roach.entering) {
          roach.poopTimer -= dt;
          if (roach.poopTimer <= 0) {
            dropPoop(roach, cfg);
            roach.poopTimer = cfg.poopIntervalSec * (0.65 + Math.random() * 0.7);
          }
        }
      }
    },

    render(ctx, now) {
      // 层级：粑粑 -> 拍扁尸体 -> 活体蟑螂
      for (const pellet of poops) {
        drawPoopPellet(ctx, pellet);
      }
      for (const corpse of corpses) {
        drawSquashedCorpse(ctx, corpse, now);
      }
      for (const roach of roaches) {
        drawLiveRoach(ctx, roach, now);
      }
    },
  };
}
