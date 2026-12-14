import { frontierAnchor, type FrontierRegion } from '../infinity-core/frontier.ts';
import { foundryCell, type FoundryStage } from '../infinity-core/foundry.ts';
import { HEIGHT, WIDTH } from './combat.ts';
import { drawPulseGlyph } from './pulse-glyph.ts';

const palettes = ['#2a2347', '#153446', '#472c37', '#163e33'];

function drawFoundry(ctx: CanvasRenderingContext2D, cell: number, stage: FoundryStage) {
  const { x, z } = frontierAnchor(cell);
  ctx.save();
  ctx.translate(x, z);
  const color = stage === 'dormant' ? '#ceb287' : '#9ce9cb';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.fillStyle = '#1c2934';
  ctx.beginPath();
  ctx.moveTo(-18, -11);
  ctx.lineTo(-11, -18);
  ctx.lineTo(18, -18);
  ctx.lineTo(18, 11);
  ctx.lineTo(11, 18);
  ctx.lineTo(-18, 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeRect(-9, -9, 18, 18);
  ctx.fillStyle = color;
  if (stage !== 'dormant') ctx.fillRect(-4, -4, 8, 8);
  if (stage === 'workshop' || stage === 'settlement') {
    ctx.strokeRect(-28, -14, 8, 11);
    ctx.strokeRect(20, 3, 8, 11);
  }
  if (stage === 'settlement') {
    ctx.beginPath();
    ctx.arc(0, 0, 33, 0, Math.PI * 2);
    ctx.setLineDash([3, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillRect(-3, -29, 6, 5);
  }
  ctx.restore();
}

export function createFrontierBackdrop(ctx: CanvasRenderingContext2D) {
  const plate = document.createElement('canvas');
  plate.width = WIDTH;
  plate.height = HEIGHT;
  const base = plate.getContext('2d')!;
  let previous: FrontierRegion | null = null;
  return (region: FrontierRegion, discovered: boolean, stage: FoundryStage) => {
    if (previous !== region) {
      previous = region;
      const light = base.createRadialGradient(180, 185, 0, 180, 220, 390);
      light.addColorStop(0, palettes[region.palette]);
      light.addColorStop(1, '#080e1b');
      base.fillStyle = light;
      base.fillRect(0, 0, WIDTH, HEIGHT);
      base.strokeStyle = '#b1bef327';
      for (let row = 0; row < 13; row++) {
        for (let col = 0; col < 9; col++) base.strokeRect(col * 40 + 1, row * 40 + 13, 38, 38);
      }
      for (const cell of region.blocked) {
        const { x, z } = frontierAnchor(cell);
        base.fillStyle = '#09121f';
        base.fillRect(x - 19, z - 19, 38, 38);
        base.strokeStyle = '#756990';
        base.strokeRect(x - 18.5, z - 18.5, 37, 37);
        base.beginPath();
        base.moveTo(x - 13, z + 12);
        base.lineTo(x, z - 13);
        base.lineTo(x + 13, z + 12);
        base.closePath();
        base.stroke();
      }
      for (const portal of region.portals) {
        const { x, z } = frontierAnchor(portal.cell);
        const color = portal.kind === 'Cross Veil' ? '#e9b0f1' : '#7de6d5';
        base.beginPath();
        base.arc(x, z, 15, 0, 2 * Math.PI);
        base.fillStyle = '#142135';
        base.fill();
        base.strokeStyle = color;
        base.stroke();
        base.fillStyle = color;
        base.fillRect(x - 3, z - 3, 6, 6);
      }
    }
    ctx.drawImage(plate, 0, 0);
    const { x, z } = frontierAnchor(region.trace.cell);
    ctx.strokeStyle = discovered ? '#9bd6d391' : '#ffe0a2';
    ctx.strokeRect(x - 12, z - 12, 24, 24);
    drawPulseGlyph(ctx, region.trace.note, x, z, 8, discovered ? '#9bd6d3' : '#ffe0a2');
    const site = foundryCell(region);
    if (site !== null) drawFoundry(ctx, site, stage);
  };
}
