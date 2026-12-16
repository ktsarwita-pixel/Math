import {
  findNavPath,
  findNearestNavNode,
  hasClearWalkLine,
  hasLineOfSight,
  NAV_MAP,
  PATROL_NODE_IDS,
  resolveCircleCollisions,
} from './mapData';
import type { AmenaState, Difficulty, NavNode, ObjectiveStage, WardrobeDef } from './types';

export interface AmenaCallbacks {
  onBell: (x: number, z: number, rings: number, strength: number) => void;
  onSpot: () => void;
  onWhisper: (x: number, z: number) => void;
  onIntroFlash: () => void;
  onCatch: () => void;
}

export interface PlayerSense {
  x: number;
  z: number;
  flashlightOn: boolean;
  crouching: boolean;
  sprinting: boolean;
  moving: boolean;
  hidingWardrobe: WardrobeDef | null;
  relicCount: number;
  stage: ObjectiveStage;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * Math.min(1, t);
}

export class AmenaAI {
  public x = 0;
  public z = -7.0;
  public yaw = 0; // faces +Z when yaw = 0 (matches Math.atan2(dx, dz))
  public state: AmenaState = 'intro';
  public opacity = 1;
  public visible = true;
  public speed = 0;
  public bellShake = 0;
  public hideLightWarning = false;

  private difficulty: Difficulty = 'normal';
  private path: NavNode[] = [];
  private stateTimer = 0;
  private bellTimer = 9;
  private repathTimer = 0;
  private losLostTimer = 0;
  private introRang = false;
  private lastKnownX = 0;
  private lastKnownZ = 0;
  private sawPlayerHide = false;
  private hideLightExposure = 0;
  private whisperCooldown = 0;
  private searchTargetWardrobe: WardrobeDef | null = null;
  private lastPatrolId = '';
  private cb: AmenaCallbacks;

  constructor(cb: AmenaCallbacks) {
    this.cb = cb;
  }

  public reset(difficulty: Difficulty): void {
    this.difficulty = difficulty;
    this.x = 0;
    this.z = -4.6;
    this.yaw = 0; // looking straight south (+Z) at player in the foyer!
    this.state = 'intro';
    this.opacity = 1;
    this.visible = true;
    this.speed = 0;
    this.bellShake = 0;
    this.stateTimer = 0;
    this.introRang = false;
    this.bellTimer = 8;
    this.repathTimer = 0;
    this.losLostTimer = 0;
    this.path = [];
    this.sawPlayerHide = false;
    this.hideLightExposure = 0;
    this.hideLightWarning = false;
    this.searchTargetWardrobe = null;
    this.whisperCooldown = 0;
  }

  /** Used after the opening cinematic: relocate straight to the haunting patrol. */
  public skipIntro(): void {
    const spawn = NAV_MAP.get('cy_ne')!;
    this.x = spawn.x;
    this.z = spawn.z;
    this.state = 'patrol';
    this.stateTimer = 0;
    this.visible = true;
    this.opacity = 1;
    this.bellTimer = 9;
    this.path = [];
    this.pickPatrolTarget();
  }

  public notifyPlayerEnteredWardrobe(w: WardrobeDef, px: number, pz: number): void {
    if (this.state === 'intro') {
      this.sawPlayerHide = false;
      return;
    }
    const dist = Math.hypot(this.x - px, this.z - pz);
    const los = hasLineOfSight(this.x, this.z, px, pz);
    const catchDist = this.difficulty === 'nightmare' ? 4.0 : 3.0;
    this.sawPlayerHide = this.state === 'chase' && los && dist < catchDist;
    this.hideLightExposure = 0;
    if (this.state === 'chase') {
      this.searchTargetWardrobe = w;
      this.lastKnownX = w.exitX;
      this.lastKnownZ = w.exitZ;
      this.setPathTo(w.exitX, w.exitZ);
    }
  }

  public notifyPlayerExitedWardrobe(): void {
    this.sawPlayerHide = false;
    this.hideLightExposure = 0;
    this.hideLightWarning = false;
    this.searchTargetWardrobe = null;
  }

  public notifyRelicPicked(px: number, pz: number): void {
    if (this.state === 'intro') return;
    const dist = Math.hypot(this.x - px, this.z - pz);
    // If she is very far away, eerily draw her closer (still safely >= 12.5m away & out of LOS)
    if (dist > 18.5) {
      const candidates = PATROL_NODE_IDS.map((id) => NAV_MAP.get(id)!).filter((n) => {
        const d = Math.hypot(n.x - px, n.z - pz);
        return d >= 12.5 && d <= 17.5 && !hasLineOfSight(n.x, n.z, px, pz);
      });
      if (candidates.length > 0) {
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        this.x = pick.x;
        this.z = pick.z;
      }
    }
    this.lastKnownX = px;
    this.lastKnownZ = pz;
    if (this.state !== 'chase') {
      this.state = 'investigate';
      this.stateTimer = 0;
      this.setPathTo(px, pz);
    }
    this.ringBell(2, 0.9);
  }

  public notifyWellSealed(px: number, pz: number): void {
    // Dramatic climax: Amena manifests across the misty courtyard, pauses briefly ringing her bell, then hunts!
    const spotA = NAV_MAP.get('cy_ne')!;
    const spotB = NAV_MAP.get('cy_sw')!;
    const dA = Math.hypot(spotA.x - px, spotA.z - pz);
    const dB = Math.hypot(spotB.x - px, spotB.z - pz);
    const chosen = dA >= dB ? spotA : spotB;
    this.x = chosen.x;
    this.z = chosen.z;
    this.visible = true;
    this.opacity = 1;
    this.yaw = Math.atan2(px - this.x, pz - this.z);
    this.state = 'stalk';
    this.stateTimer = 1.65; // dramatic breath before relentless final chase
    this.lastKnownX = px;
    this.lastKnownZ = pz;
    this.ringBell(3, 1.0);
    this.cb.onSpot();
  }

  private ringBell(rings: number, strength = 0.85): void {
    this.bellShake = 1.0;
    this.cb.onBell(this.x, this.z, rings, strength);
  }

  private setPathTo(tx: number, tz: number): void {
    const start = findNearestNavNode(this.x, this.z, true);
    const goal = findNearestNavNode(tx, tz, true);
    this.path = findNavPath(start.id, goal.id);
    // Drop first node if already right on top of it and we can walk to second
    if (
      this.path.length > 1 &&
      Math.hypot(this.path[0].x - this.x, this.path[0].z - this.z) < 0.9
    ) {
      this.path.shift();
    }
  }

  private pickPatrolTarget(awayFromX?: number, awayFromZ?: number): void {
    const pool = PATROL_NODE_IDS.filter((id) => {
      if (id === this.lastPatrolId) return false;
      const n = NAV_MAP.get(id)!;
      if (awayFromX !== undefined && awayFromZ !== undefined) {
        return Math.hypot(n.x - awayFromX, n.z - awayFromZ) > 10.5;
      }
      return Math.hypot(n.x - this.x, n.z - this.z) > 4.5;
    });
    const list = pool.length > 0 ? pool : PATROL_NODE_IDS;
    const id = list[Math.floor(Math.random() * list.length)];
    this.lastPatrolId = id;
    const node = NAV_MAP.get(id)!;
    this.setPathTo(node.x, node.z);
  }

  private getSpeeds(p: PlayerSense): { patrol: number; investigate: number; chase: number } {
    const nm = this.difficulty === 'nightmare' ? 1.16 : 1.0;
    const esc = p.stage === 'escape' ? 0.25 : 0;
    const r = p.relicCount;
    return {
      patrol: (1.35 + r * 0.12 + esc) * nm,
      investigate: (1.95 + r * 0.14 + esc) * nm,
      chase: (2.78 + r * 0.14 + esc) * nm,
    };
  }

  private moveToward(tx: number, tz: number, spd: number, dt: number): number {
    const dx = tx - this.x;
    const dz = tz - this.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) {
      this.speed = 0;
      return dist;
    }
    const step = Math.min(dist, spd * dt);
    const nx = this.x + (dx / dist) * step;
    const nz = this.z + (dz / dist) * step;
    const resolved = resolveCircleCollisions(nx, nz, 0.31);
    this.x = resolved.x;
    this.z = resolved.z;
    this.speed = spd;
    const desiredYaw = Math.atan2(dx, dz);
    this.yaw = lerpAngle(this.yaw, desiredYaw, dt * 7.5);
    return Math.hypot(tx - this.x, tz - this.z);
  }

  private followPath(spd: number, dt: number): boolean {
    while (this.path.length > 1) {
      const next = this.path[1];
      if (hasClearWalkLine(this.x, this.z, next.x, next.z)) {
        this.path.shift();
      } else {
        break;
      }
    }
    if (this.path.length === 0) {
      this.speed = 0;
      return true;
    }
    const wp = this.path[0];
    const rem = this.moveToward(wp.x, wp.z, spd, dt);
    if (rem < 0.42) {
      this.path.shift();
    }
    return this.path.length === 0;
  }

  public update(dt: number, p: PlayerSense): void {
    this.bellShake = Math.max(0, this.bellShake - dt * 1.35);
    this.whisperCooldown = Math.max(0, this.whisperCooldown - dt);
    this.hideLightWarning = false;

    // 1. Opening haunting apparition at the far end of the hallway
    if (this.state === 'intro') {
      this.stateTimer += dt;
      this.yaw = Math.atan2(p.x - this.x, p.z - this.z);
      this.speed = 0;
      if (!this.introRang && this.stateTimer >= 0.75) {
        this.introRang = true;
        this.cb.onIntroFlash();
        this.ringBell(2, 0.85);
      }
      if (this.stateTimer > 2.1) {
        this.opacity = Math.max(0, 1 - (this.stateTimer - 2.1) / 1.15);
      }
      if (this.stateTimer >= 3.35) {
        // Relocate safely to the far rainy courtyard and begin haunting
        const spawn = NAV_MAP.get('cy_ne')!;
        this.x = spawn.x;
        this.z = spawn.z;
        this.opacity = 1;
        this.visible = true;
        this.state = 'patrol';
        this.stateTimer = 0;
        this.bellTimer = 9;
        this.pickPatrolTarget(p.x, p.z);
      }
      return;
    }

    const speeds = this.getSpeeds(p);
    const dx = p.x - this.x;
    const dz = p.z - this.z;
    const dist = Math.hypot(dx, dz);
    const hiding = p.hidingWardrobe !== null;
    const nm = this.difficulty === 'nightmare';

    // Vision & hearing evaluation (only when player is NOT hidden)
    let canSee = false;
    if (!hiding) {
      let sightRange = p.flashlightOn
        ? p.crouching
          ? 9.8
          : 13.8
        : p.crouching
        ? 4.4
        : 6.8;
      if (nm) sightRange *= 1.18;
      if (p.stage === 'escape') sightRange += 3.0;

      if (dist < sightRange && hasLineOfSight(this.x, this.z, p.x, p.z)) {
        // Wide eerie peripheral awareness + 360° close sense
        const fx = Math.sin(this.yaw);
        const fz = Math.cos(this.yaw);
        const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
        if (dist < 3.1 || dot > 0.12 || this.state === 'chase') {
          canSee = true;
        }
      }
    }

    // Hearing player footsteps
    if (!hiding && p.moving && this.state !== 'chase' && this.state !== 'stalk') {
      const hearRange = p.sprinting ? (nm ? 13 : 11) : p.crouching ? 1.5 : 4.2;
      if (dist < hearRange) {
        this.lastKnownX = p.x;
        this.lastKnownZ = p.z;
        if (this.state !== 'investigate' || this.repathTimer <= 0) {
          this.state = 'investigate';
          this.stateTimer = 0;
          this.repathTimer = 1.2;
          this.setPathTo(p.x, p.z);
        }
      }
    }

    // Check hiding flashlight exposure when Amena is close to the player's wardrobe
    if (hiding && p.hidingWardrobe) {
      const w = p.hidingWardrobe;
      const wd = Math.hypot(this.x - w.exitX, this.z - w.exitZ);
      if (this.sawPlayerHide && wd < 1.35) {
        this.cb.onCatch();
        return;
      }
      if (p.flashlightOn && wd < 5.2 && hasLineOfSight(this.x, this.z, w.exitX, w.exitZ)) {
        this.hideLightWarning = true;
        this.hideLightExposure += dt;
        const limit = nm ? 1.25 : 2.0;
        if (this.hideLightExposure >= limit) {
          this.cb.onCatch();
          return;
        }
      } else {
        this.hideLightExposure = Math.max(0, this.hideLightExposure - dt * 1.4);
      }
    }

    // Direct catch check
    if (!hiding && dist < 1.08 && hasLineOfSight(this.x, this.z, p.x, p.z)) {
      this.cb.onCatch();
      return;
    }

    // Subtle eerie whisper when drifting close
    if (dist < 7.5 && this.whisperCooldown <= 0 && this.state !== 'chase') {
      this.whisperCooldown = 7 + Math.random() * 5;
      this.cb.onWhisper(this.x, this.z);
    }

    // Periodic ambient brass handbell cue
    this.bellTimer -= dt;
    if (this.bellTimer <= 0 && this.state === 'patrol') {
      this.bellTimer = nm ? 10 + Math.random() * 5 : 8.5 + Math.random() * 4.5;
      this.ringBell(2, 0.78);
    }

    this.repathTimer = Math.max(0, this.repathTimer - dt);

    // State transitions
    switch (this.state) {
      case 'patrol': {
        if (canSee) {
          this.lastKnownX = p.x;
          this.lastKnownZ = p.z;
          if (dist > 7.2) {
            // Iconic eerie pause + head tilt + bell ring before lunging!
            this.state = 'stalk';
            this.stateTimer = nm ? 0.55 : 0.95;
            this.ringBell(2, 0.95);
            this.cb.onSpot();
          } else {
            this.state = 'chase';
            this.losLostTimer = 0;
            this.ringBell(3, 1.0);
            this.cb.onSpot();
          }
          return;
        }
        const done = this.followPath(speeds.patrol, dt);
        if (done) {
          this.stateTimer += dt;
          if (this.stateTimer > 1.4) {
            this.stateTimer = 0;
            this.pickPatrolTarget();
          }
        }
        break;
      }

      case 'stalk': {
        this.speed = 0;
        this.yaw = lerpAngle(this.yaw, Math.atan2(dx, dz), dt * 8);
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          if (hiding && !this.sawPlayerHide) {
            this.state = 'investigate';
            this.stateTimer = 0;
            this.setPathTo(this.lastKnownX, this.lastKnownZ);
          } else {
            this.state = 'chase';
            this.losLostTimer = 0;
            this.setPathTo(p.x, p.z);
          }
        }
        break;
      }

      case 'investigate': {
        if (canSee) {
          this.lastKnownX = p.x;
          this.lastKnownZ = p.z;
          this.state = 'chase';
          this.losLostTimer = 0;
          this.ringBell(2, 1.0);
          this.cb.onSpot();
          return;
        }
        const done = this.followPath(speeds.investigate, dt);
        if (done) {
          if (this.stateTimer === 0) {
            this.ringBell(1, 0.72);
          }
          this.stateTimer += dt;
          if (this.stateTimer > 2.6) {
            this.state = 'patrol';
            this.stateTimer = 0;
            this.pickPatrolTarget();
          }
        }
        break;
      }

      case 'chase': {
        if (hiding) {
          // Glide to the wardrobe exit where the player vanished, then creepily peek!
          const done = this.followPath(speeds.investigate, dt);
          if (done || (this.searchTargetWardrobe && Math.hypot(this.x - this.searchTargetWardrobe.exitX, this.z - this.searchTargetWardrobe.exitZ) < 1.25)) {
            if (this.sawPlayerHide) {
              this.cb.onCatch();
              return;
            }
            this.state = 'search_wardrobe';
            this.stateTimer = 3.1;
            this.ringBell(1, 0.92);
            this.cb.onWhisper(this.x, this.z);
          }
          return;
        }

        if (canSee) {
          this.lastKnownX = p.x;
          this.lastKnownZ = p.z;
          this.losLostTimer = 0;
        } else {
          this.losLostTimer += dt;
          if (this.losLostTimer > (p.stage === 'escape' ? 7.0 : 4.2)) {
            this.state = 'investigate';
            this.stateTimer = 0;
            this.setPathTo(this.lastKnownX, this.lastKnownZ);
            return;
          }
        }

        // Direct glide when unobstructed; otherwise A* around walls/doorways
        if (canSee && hasClearWalkLine(this.x, this.z, p.x, p.z)) {
          this.moveToward(p.x, p.z, speeds.chase, dt);
        } else {
          if (this.repathTimer <= 0) {
            this.repathTimer = 0.45;
            this.setPathTo(this.lastKnownX, this.lastKnownZ);
          }
          const done = this.followPath(speeds.chase, dt);
          if (done && !canSee) {
            this.state = 'investigate';
            this.stateTimer = 0;
          }
        }
        break;
      }

      case 'search_wardrobe': {
        this.speed = 0;
        if (!hiding && canSee) {
          this.state = 'chase';
          this.losLostTimer = 0;
          this.cb.onSpot();
          return;
        }
        if (this.searchTargetWardrobe) {
          const wy = Math.atan2(
            this.searchTargetWardrobe.x - this.x,
            this.searchTargetWardrobe.z - this.z
          );
          this.yaw = lerpAngle(this.yaw, wy, dt * 4.5);
        }
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          // Leave the room so the player isn't camped forever!
          this.state = 'patrol';
          this.stateTimer = 0;
          this.searchTargetWardrobe = null;
          this.pickPatrolTarget(p.x, p.z);
        }
        break;
      }

      case 'banished':
        this.speed = 0;
        break;
    }
  }
}
