import { GUARDIAN_HEALTH, HEIGHT, WIDTH, pulseRadius, type Combat, type Point } from './combat.ts';

export type Renderer = (state: Combat, showGuardian?: boolean) => void;

export function drawBackdrop(ctx: CanvasRenderingContext2D) {
  const glow = ctx.createRadialGradient(180, 185, 18, 180, 245, 370);
  glow.addColorStop(0, '#17303b');
  glow.addColorStop(.52, '#0e202d');
  glow.addColorStop(1, '#060e18');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  let seed = 4389;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < 220; i++) {
    const x = noise() * WIDTH;
    const y = noise() * HEIGHT;
    const size = noise() > .94 ? 1.65 : .7;
    ctx.fillStyle = `rgba(156, 226, 223, ${.12 + noise() * .4})`;
    ctx.fillRect(x, y, size, size);
  }
  ctx.strokeStyle = '#b4ece41a';
  ctx.lineWidth = .7;
  ctx.beginPath();
  for (let x = 12; x < WIDTH; x += 24) { ctx.moveTo(x, 0); ctx.lineTo(x, HEIGHT); }
  for (let y = 12; y < HEIGHT; y += 24) { ctx.moveTo(0, y); ctx.lineTo(WIDTH, y); }
  ctx.stroke();

  for (const radius of [82, 108, 131]) {
    ctx.strokeStyle = radius === 108 ? '#7de6d560' : '#7de6d52e';
    ctx.setLineDash(radius === 108 ? [15, 7, 2, 7] : []);
    ctx.beginPath();
    ctx.arc(180, 172, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    const x = 180 + Math.cos(angle) * 115;
    const y = 172 + Math.sin(angle) * 115;
    ctx.fillStyle = i % 3 === 0 ? '#83babb' : '#4d7882';
    ctx.fillRect(x - 1, y - 1, 3, 3);
  }
  ctx.strokeStyle = '#416369';
  ctx.strokeRect(9.5, 9.5, WIDTH - 19, HEIGHT - 19);
  ctx.strokeStyle = '#689b9860';
  ctx.beginPath();
  ctx.arc(180, 420, 57, Math.PI * .11, Math.PI * .89);
  ctx.arc(180, 420, 57, Math.PI * 1.11, Math.PI * 1.89);
  ctx.stroke();
}

export function canvasRenderer(canvas: HTMLCanvasElement): Renderer {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  function circle(at: Point, radius: number, stroke: string, fill?: string) {
    if (radius <= 0) return;
    ctx!.beginPath();
    ctx!.arc(at.x, at.y, radius, 0, Math.PI * 2);
    if (fill) { ctx!.fillStyle = fill; ctx!.fill(); }
    ctx!.strokeStyle = stroke;
    ctx!.stroke();
  }

  function diamond(at: Point, radius: number, angle: number, color: string) {
    ctx!.save();
    ctx!.translate(at.x, at.y);
    ctx!.rotate(angle);
    ctx!.shadowColor = color;
    ctx!.shadowBlur = 13;
    ctx!.fillStyle = color;
    ctx!.fillRect(-radius, -radius, radius * 2, radius * 2);
    ctx!.restore();
  }

  return (state, showGuardian = true) => {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    if (state.warning) {
      const warning = state.warning;
      ctx.lineWidth = 2;
      circle(warning, warning.radius, '#ffc17c', '#e6994b26');
      circle(warning, warning.radius * Math.max(.05, warning.ticks / warning.duration), '#ffc17c8f');
    }
    if (state.blast) {
      ctx.lineWidth = 3;
      circle(state.blast, state.blast.radius * (1.05 - state.blast.ticks * .02), '#ff986a', '#ff925d44');
    }
    if (state.pulse) {
      ctx.lineWidth = 2;
      circle(state.pulse, pulseRadius(state.pulse), '#7ef5dd', '#7ef5dd1c');
    }

    ctx.lineWidth = 1.2;
    if (showGuardian) {
      const guardianColor = state.struck ? '#fffbd8' : state.guardianHealth <= GUARDIAN_HEALTH / 2 ? '#ff8d73' : '#deb875';
      circle(state.guardian, 35, guardianColor + '70');
      for (let i = 0; i < 3; i++) {
        const theta = state.tick / 38 + Math.PI * 2 * i / 3;
        diamond({ x: state.guardian.x + Math.cos(theta) * 29, y: state.guardian.y + Math.sin(theta) * 29 }, 4, theta, guardianColor);
      }
      if (state.guardianHealth) {
        diamond(state.guardian, 13, Math.PI / 4 + state.tick / 100, guardianColor);
        diamond(state.guardian, 6, Math.PI / 4 - state.tick / 100, '#fff0ba');
      }
    }
    if (state.dashTicks) {
      for (let i = 1; i <= 6; i++) {
        const behind = { x: state.player.x - state.dashHeading.x * i * 6, y: state.player.y - state.dashHeading.y * i * 6 };
        diamond(behind, 5 - i * .4, Math.PI / 4, '#82edd0' + (80 - i * 10).toString(16).padStart(2, '0'));
      }
    }
    circle(state.player, 13, '#7de6d57a');
    diamond(state.player, 6, Math.PI / 4, state.hurt ? '#ff8d73' : '#a4fae4');
  };
}
