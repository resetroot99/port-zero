import { orbitPair, type EclipsePhase } from '../infinity-core/eclipse.ts';
import { frontierAnchor, type FrontierRegion } from '../infinity-core/frontier.ts';

export function drawEclipseOverlay(ctx: CanvasRenderingContext2D, region: FrontierRegion,
  site: { lens: number; chart: number }, phase: EclipsePhase | null, watch: number) {
  const lens = frontierAnchor(site.lens);
  const chart = frontierAnchor(site.chart);
  const found = phase === 'revealed' || phase === 'befriended';
  ctx.save();
  ctx.strokeStyle = '#ccaeff';
  ctx.lineWidth = 1.5;
  for (let band = -2; band <= 2; band++) {
    ctx.beginPath();
    ctx.moveTo(lens.x - 27, lens.z + band * 6);
    ctx.quadraticCurveTo(lens.x, lens.z + band * 6 - 27, lens.x + 27, lens.z + band * 6);
    ctx.stroke();
  }

  ctx.strokeStyle = '#e9d6ac';
  ctx.fillStyle = '#252239';
  ctx.fillRect(chart.x - 13, chart.z - 13, 26, 26);
  ctx.strokeRect(chart.x - 13, chart.z - 13, 26, 26);
  for (const y of [-6, 0, 6]) {
    ctx.beginPath();
    ctx.moveTo(chart.x - 7, chart.z + y);
    ctx.lineTo(chart.x + 7, chart.z + y);
    ctx.stroke();
  }

  if (phase) {
    const pair = orbitPair(region);
    const time = found ? pair.eclipse : watch;
    for (const [radius, period, offset] of [[14, pair.inner, pair.innerOffset], [24, pair.outer, pair.outerOffset]]) {
      const angle = 2 * Math.PI * (time + offset) / period;
      ctx.strokeStyle = '#9c82cf';
      ctx.beginPath();
      ctx.arc(lens.x, lens.z, radius, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = '#fcdfad';
      ctx.beginPath();
      ctx.arc(lens.x + radius * Math.sin(angle), lens.z - radius * Math.cos(angle), 3, 0, 2 * Math.PI);
      ctx.fill();
    }
    if (phase !== 'scanned') {
      const y = chart.z - 46;
      ctx.strokeStyle = '#cfb4ef';
      for (const radius of [11, 19]) {
        ctx.beginPath();
        ctx.arc(chart.x, y, radius, 0, 2 * Math.PI);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(chart.x, y);
      ctx.lineTo(chart.x, y - 23);
      ctx.strokeStyle = '#ffe0a2';
      ctx.stroke();
      ctx.fillStyle = '#ffe0a2';
      ctx.fillRect(chart.x - 2, y - 21, 4, 4);
      ctx.fillRect(chart.x - 2, y - 13, 4, 4);
    }
  }

  if (found) {
    ctx.translate(lens.x, lens.z - 27);
    ctx.shadowColor = '#ffd190';
    ctx.shadowBlur = 15;
    ctx.fillStyle = '#f6c77e';
    ctx.beginPath();
    ctx.moveTo(0, -23);
    ctx.bezierCurveTo(19, -5, 10, 10, 0, 13);
    ctx.bezierCurveTo(-12, 10, -15, -1, 0, -23);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff2c9';
    ctx.beginPath();
    ctx.ellipse(0, 3, 3, 6, 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
}
