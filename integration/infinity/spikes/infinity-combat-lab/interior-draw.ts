import { HEIGHT, WIDTH, type Point } from './combat.ts';
import { INTERIOR, type Journey } from './journey.ts';

const { star, lookout, secondLook, distortion, egress } = INTERIOR;
const tau = Math.PI * 2;
const rings = [
  { width: 58, height: 27, tilt: -.32, speed: .027, size: 4, color: '#d5b6ec' },
  { width: 91, height: 43, tilt: .32, speed: .014, size: 6, color: '#b4e9e6' },
  { width: 119, height: 68, tilt: -.41, speed: .009, size: 3, color: '#ffcead' },
];

export function createInteriorBackdrop(ctx: CanvasRenderingContext2D) {
  const texture = document.createElement('canvas');
  texture.width = WIDTH;
  texture.height = HEIGHT;
  const base = texture.getContext('2d');
  if (!base) throw new Error('Canvas unavailable for the miniature interior');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');

  const glow = base.createRadialGradient(star.x, star.y, 4, star.x, star.y, 320);
  glow.addColorStop(0, '#48364d');
  glow.addColorStop(.39, '#15192c');
  glow.addColorStop(.75, '#0b1020');
  glow.addColorStop(1, '#080a12');
  base.fillStyle = glow;
  base.fillRect(0, 0, WIDTH, HEIGHT);

  for (let i = 0; i < 160; i++) {
    const x = ((i * 9397 + 1537) % 13499) / 13499 * WIDTH;
    const y = ((i * 7529 + 2179) % 9133) / 9133 * HEIGHT;
    base.fillStyle = i % 7 ? '#e3d9fb40' : '#f7e6bd9c';
    const size = i % 7 ? .85 : 1.45;
    base.fillRect(x, y, size, size);
  }

  base.strokeStyle = '#837ba367';
  base.lineWidth = 1;
  for (const [x, y, inset] of [[12, 26, 42], [27, 42, 32], [48, 60, 24]]) {
    base.beginPath();
    base.moveTo(x, HEIGHT - y - inset);
    base.lineTo(x, y + inset);
    base.lineTo(x + inset, y);
    base.lineTo(WIDTH - x - inset, y);
    base.lineTo(WIDTH - x, y + inset);
    base.lineTo(WIDTH - x, HEIGHT - y - inset);
    base.lineTo(WIDTH - x - inset, HEIGHT - y);
    base.lineTo(x + inset, HEIGHT - y);
    base.closePath();
    base.stroke();
  }
  for (const y of [100, 128, 156, 388, 416, 444]) {
    base.strokeStyle = '#837ba34b';
    base.beginPath();
    base.moveTo(14, y);
    base.lineTo(51, y + 9);
    base.moveTo(WIDTH - 14, y);
    base.lineTo(WIDTH - 51, y + 9);
    base.stroke();
  }
  base.fillStyle = '#cfa76a';
  for (const y of [41, HEIGHT - 41]) {
    for (const x of [60, 72, WIDTH - 72, WIDTH - 60]) base.fillRect(x, y, 6, 2);
  }

  const halo = base.createRadialGradient(star.x, star.y, 4, star.x, star.y, 88);
  halo.addColorStop(0, '#fff4d4');
  halo.addColorStop(.19, '#f4a971ed');
  halo.addColorStop(.32, '#d67c9e66');
  halo.addColorStop(1, '#e68d9d00');
  base.fillStyle = halo;
  base.fillRect(star.x - 88, star.y - 88, 176, 176);

  function line(points: readonly Point[], color: string, dashes: number[] = []) {
    ctx.setLineDash(dashes);
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function marker({ x, y }: Point, size: number, color: string) {
    ctx.lineWidth = 1.6;
    line([{ x: x - size, y }, { x, y: y - size }, { x: x + size, y }, { x, y: y + size }, { x: x - size, y }], color);
    ctx.fillStyle = color;
    ctx.fillRect(x - 2, y - 2, 4, 4);
  }

  function drawDistortion(time: number, intensity: number) {
    for (let i = 0; i < 6; i++) {
      const y = distortion.y + i * 8 - 20;
      ctx.beginPath();
      ctx.moveTo(distortion.x - 47, y);
      ctx.bezierCurveTo(distortion.x - 17, y, distortion.x - 30, y - intensity, distortion.x, y - intensity);
      ctx.bezierCurveTo(distortion.x + 24, y - intensity, distortion.x + 19, y, distortion.x + 51, y);
      ctx.strokeStyle = i % 2 ? '#a58ce7ad' : '#cabbfbcd';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      const travel = ((time * 1.65 + i * 17) % 98) / 98;
      const rise = Math.sin(travel * Math.PI) ** 3 * intensity;
      ctx.fillStyle = '#fff0e0';
      ctx.fillRect(distortion.x - 47 + travel * 98, y - rise, 2, 2);
    }
  }

  return (journey: Journey) => {
    const time = motion.matches ? 0 : journey.elapsed;
    const observation = journey.interior;
    ctx.drawImage(texture, 0, 0);
    ctx.lineWidth = 1;
    for (const [index, ring] of rings.entries()) {
      const angle = 1.1 + index * 2.7 + time * ring.speed;
      ctx.save();
      ctx.translate(star.x, star.y);
      ctx.rotate(ring.tilt);
      ctx.beginPath();
      ctx.ellipse(0, 0, ring.width, ring.height, 0, 0, tau);
      ctx.strokeStyle = observation.secondLook ? '#c7afe594' : '#9589c565';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * ring.width, Math.sin(angle) * ring.height, ring.size, 0, tau);
      ctx.fillStyle = ring.color;
      ctx.fill();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(star.x, star.y, 12, 0, tau);
    ctx.fillStyle = '#fff1cf';
    ctx.fill();
    line([{ x: star.x - 24, y: star.y }, { x: star.x + 24, y: star.y }], '#ffdeaa85');

    if (!observation.observed) {
      marker(lookout, 14, '#ffe0aa');
      line([lookout, { x: 176, y: 449 }], '#ffe0aa8a', [2, 7]);
    } else {
      drawDistortion(time, observation.sawPresence ? 36 : 21);
      if (!observation.sawPresence) {
        marker(secondLook, 8, observation.secondLook ? '#efd1fd' : '#a38ac9a6');
        line([lookout, { x: 256, y: 326 }, distortion], '#dbc5fa90', [3, 7]);
        marker(distortion, 19, '#efdcff');
      } else {
        line([distortion, { x: 297, y: 140 }, egress], '#ffe0aa91', [3, 7]);
        marker(egress, 16, '#ffe0aa');
      }
    }
  };
}
