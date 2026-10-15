import { useEffect, useRef } from 'react';
import type { CombatPoint, PulseId, WeaponId } from '../expansion/combat';
import { CombatPatterns, pulseFrameIndex, pulseFramePath, weaponProjectilePath } from '../expansion/combat';
import { canonicalItemId, type Loadout } from '../learning/progression';
import { ModularShip, MapPreview } from '../expansion/ModularShip';
import { shipAssetUrl } from '../expansion/shipRenderer';

const targets = (): CombatPoint[] => [
  { id: 11, x: 260, y: 420, active: true }, { id: 12, x: 360, y: 365, active: true }, { id: 13, x: 460, y: 430, active: true },
  { id: 14, x: 310, y: 500, active: true }, { id: 15, x: 410, y: 505, active: true },
];
const point = (x: number, y: number) => ({ x: 60 + (x - 360) * .12, y: 28 + (y - 360) * .12 });

export function PartPreview({ slot, id, loadout, reduced = false }: { slot: keyof Loadout; id: string; loadout: Loadout; reduced?: boolean }) {
  if (slot === 'map') return <span className="part-preview part-map"><MapPreview id={id} /></span>;
  if (slot === 'power') {
    const canonical = canonicalItemId('power', id);
    if (!canonical.startsWith('pulse.')) return <span className="part-preview part-power legacy-power-preview" aria-hidden="true">
      {canonical === 'power.shield' ? '⬡' : canonical === 'power.slow' ? '◷' : '⊛'}
    </span>;
    return <CombatPreview id={id} kind="pulse" reduced={reduced} />;
  }
  if (slot === 'weapon') return <CombatPreview id={id} kind="weapon" reduced={reduced} />;
  if (slot === 'trail') {
    return <span className="part-preview part-trail" aria-hidden="true"><ModularShip loadout={loadout} /><img className="trail-particle" src={shipAssetUrl(id)} alt="" /></span>;
  }
  if (slot === 'decal') return <span className="part-preview part-decal" aria-hidden="true"><ModularShip loadout={loadout} />{id === 'decal.star' || id === 'star' ? <span className="decal-mark decal-star" /> : null}</span>;
  return <span className="part-preview part-ship" aria-hidden="true"><ModularShip loadout={loadout} /></span>;
}

export function TrailPreview({ id, reduced = false }: { id: string; reduced?: boolean }) {
  return <span className={`builder-trail ${reduced ? 'trail-reduced' : ''}`} aria-hidden="true"><img src={shipAssetUrl(id)} alt="" /></span>;
}

export function WeaponPreview({ id, compact = false, reduced = false }: { id: string; compact?: boolean; reduced?: boolean }) {
  return <CombatPreview id={id} kind="weapon" reduced={reduced} compact={compact} />;
}

function CombatPreview({ id, kind, reduced, compact = false }: { id: string; kind: 'weapon' | 'pulse'; reduced: boolean; compact?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canonicalId = canonicalItemId(kind === 'weapon' ? 'weapon' : 'power', id);
  useEffect(() => {
    const canvasValue = canvasRef.current;
    if (!canvasValue) return;
    const contextValue = canvasValue.getContext('2d');
    if (!contextValue) return;
    const canvas: HTMLCanvasElement = canvasValue;
    const context: CanvasRenderingContext2D = contextValue;
    let running = true, visible = true, raf = 0, previous = 0, elapsed = 0, needsReset = true;
    let simulation = new CombatPatterns(), combatTargets = targets();
    const ship = { x: 360, y: 780 };
    const projectileImage = new Image(); projectileImage.decoding = 'async'; projectileImage.src = kind === 'weapon' ? weaponProjectilePath(canonicalId as WeaponId) : '';
    const pulseFrames = kind === 'pulse' ? Array.from({ length: 6 }, (_, frame) => {
      const image = new Image(); image.decoding = 'async'; image.src = pulseFramePath(canonicalId as PulseId, frame); return image;
    }) : [];
    function reset(): void {
      simulation.clear(); combatTargets = targets(); elapsed = 0; previous = 0; needsReset = false;
      if (kind === 'pulse') simulation.activatePulse(canonicalId as PulseId, 360, 610);
    }
    function draw(now: number, dt: number, advance: boolean): void {
      if (needsReset) reset();
      if (advance) {
        if (kind === 'weapon') simulation.fire(canonicalId as WeaponId, ship, combatTargets, dt, true);
        simulation.step(dt, combatTargets);
        elapsed += dt;
        if (kind === 'pulse' && elapsed >= 1.15 && simulation.pulses.length === 0) simulation.activatePulse(canonicalId as PulseId, 360, 610);
        if (elapsed >= 2) reset();
      }
      context.clearRect(0, 0, canvas.width, canvas.height); context.imageSmoothingEnabled = false;
      context.fillStyle = '#0b1529'; context.fillRect(0, 0, canvas.width, canvas.height);
      drawStars(context, elapsed);
      for (const enemy of combatTargets) drawEnemy(context, enemy);
      if (kind === 'weapon') drawWeapon(context, simulation, projectileImage, canonicalId);
      else drawPulse(context, simulation, pulseFrames, canonicalId);
      drawShipMark(context, ship);
      void now;
    }
    const tick = (now: number) => {
      if (!running) return;
      const dt = previous ? Math.max(0, Math.min(.05, (now - previous) / 1000)) : 0;
      previous = now;
      draw(now, dt, !document.hidden && visible && !reduced);
      if (!document.hidden && visible && !reduced) raf = requestAnimationFrame(tick);
      else if (document.hidden || !visible) needsReset = true;
    };
    const observer = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver(entries => {
      const wasVisible = visible; visible = Boolean(entries[0]?.isIntersecting);
      if (visible && !wasVisible) { needsReset = true; previous = 0; raf = requestAnimationFrame(tick); }
      if (!visible) { cancelAnimationFrame(raf); draw(performance.now(), 0, false); }
    }, { rootMargin: '64px' });
    observer?.observe(canvas);
    const visibility = () => { if (document.hidden) { cancelAnimationFrame(raf); needsReset = true; } else { previous = 0; raf = requestAnimationFrame(tick); } };
    document.addEventListener('visibilitychange', visibility);
    if (reduced) for (let step = 0; step < 15; step++) draw(0, .05, true);
    else if (!observer || canvas.getBoundingClientRect().width) raf = requestAnimationFrame(tick);
    return () => { running = false; cancelAnimationFrame(raf); observer?.disconnect(); document.removeEventListener('visibilitychange', visibility); simulation.clear(); };
  }, [canonicalId, kind, reduced]);
  return <span className={`part-preview combat-preview ${kind === 'weapon' ? 'part-weapon' : 'part-power'} ${compact ? 'compact-effect' : ''}`} data-preview-id={canonicalId} data-preview-kind={kind} aria-hidden="true">
    <canvas ref={canvasRef} width={120} height={90} />
  </span>;
}

function drawEnemy(ctx: CanvasRenderingContext2D, enemy: CombatPoint) {
  const p = point(enemy.x, enemy.y); ctx.fillStyle = '#dd897f';
  ctx.fillRect(p.x - 5, p.y - 3, 10, 7); ctx.fillRect(p.x - 8, p.y, 16, 3); ctx.fillRect(p.x - 2, p.y + 3, 4, 3);
}
function drawShipMark(ctx: CanvasRenderingContext2D, ship: { x: number; y: number }) {
  const p = point(ship.x, ship.y); ctx.fillStyle = '#dcecff'; ctx.fillRect(p.x - 4, p.y - 4, 8, 9); ctx.fillRect(p.x - 8, p.y + 1, 16, 3); ctx.fillStyle = '#5ad6e6'; ctx.fillRect(p.x - 1, p.y - 6, 2, 3);
}
function drawStars(ctx: CanvasRenderingContext2D, elapsed: number) {
  ctx.fillStyle = '#90afd5';
  for (let i = 0; i < 12; i++) { const x = (i * 47 + 12) % 120, y = (i * 31 + elapsed * 24) % 88; ctx.fillRect(x, y, 1, 2); }
}
function drawWeapon(ctx: CanvasRenderingContext2D, simulation: CombatPatterns, sprite: HTMLImageElement, id: string) {
  for (const beam of simulation.beams) {
    const start = point(beam.x, beam.y), end = point(beam.x, beam.y - 500);
    ctx.globalAlpha = .78; ctx.strokeStyle = effectColor(id); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(start.x, start.y); ctx.lineTo(end.x, end.y); ctx.stroke(); ctx.globalAlpha = 1;
  }
  for (const projectile of simulation.projectiles) {
    const p = point(projectile.x, projectile.y), size = projectile.weapon.includes('mortar') || projectile.weapon.includes('saw') ? 8 : 5;
    if (sprite.complete && sprite.naturalWidth) {
      const ratio = sprite.naturalWidth / Math.max(sprite.naturalHeight, 1), width = Math.min(14, size * ratio);
      ctx.drawImage(sprite, p.x - width / 2, p.y - size / 2, width, size);
    } else { ctx.fillStyle = effectColor(id); ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size); }
  }
  const chains = simulation.projectiles.filter(projectile => projectile.weapon === 'weapon.chain-spark' && projectile.hitIds.length);
  for (const projectile of chains) { const start = point(projectile.x, projectile.y); ctx.strokeStyle = '#ffe26f'; ctx.beginPath(); ctx.moveTo(start.x, start.y); ctx.lineTo(60, 35); ctx.stroke(); }
}
function drawPulse(ctx: CanvasRenderingContext2D, simulation: CombatPatterns, frames: HTMLImageElement[], id: string) {
  const pulse = simulation.pulses[0]; if (!pulse) return;
  const frame = frames[pulseFrameIndex(pulse.age, pulse.duration)];
  const p = point(pulse.x, pulse.y), size = id === 'pulse.solar-wall' ? 74 : 65;
  if (frame?.complete && frame.naturalWidth) ctx.drawImage(frame, p.x - size / 2, p.y - size / 2, size, size);
  else { ctx.strokeStyle = effectColor(id); ctx.lineWidth = 3; ctx.globalAlpha = Math.max(.3, 1 - pulse.age / pulse.duration); ctx.beginPath(); ctx.arc(p.x, p.y, pulse.age / pulse.duration * 34, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
}
function effectColor(id: string): string {
  if (/frost|ice|lattice/.test(id)) return '#b6efff'; if (/fire|meteor|burst|mortar/.test(id)) return '#ff9c61';
  if (/prism|rainbow|beam|nova|solar/.test(id)) return '#cb8dff'; if (/volt|chain|lightning|thunder/.test(id)) return '#ffe26f';
  if (/seeker|firefly|green|guardian/.test(id)) return '#a7f28b'; return '#71efff';
}
