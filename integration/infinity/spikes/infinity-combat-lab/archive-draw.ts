import { RECORD } from './archive.ts';
import { HEIGHT, WIDTH } from './combat.ts';
import { drawPulseGlyph } from './pulse-glyph.ts';

const gold = '#ffdda4';
const bronze = '#b49a746e';
const aqua = '#8de8d6';

export function createArchiveBackdrop(ctx: CanvasRenderingContext2D) {
  const room = document.createElement('canvas');
  room.width = WIDTH;
  room.height = HEIGHT;
  const base = room.getContext('2d');
  if (!base) throw new Error('Canvas unavailable for the archive');

  const lighting = base.createRadialGradient(180, 244, 18, 180, 244, 293);
  lighting.addColorStop(0, '#382d35');
  lighting.addColorStop(.53, '#201c2a');
  lighting.addColorStop(1, '#0b101a');
  base.fillStyle = lighting;
  base.fillRect(0, 0, WIDTH, HEIGHT);

  base.strokeStyle = bronze;
  for (const x of [18, 31, 69, 82]) {
    base.beginPath();
    base.moveTo(x, 454);
    base.lineTo(x, 94);
    base.lineTo(x + 33, 62);
    base.lineTo(WIDTH - x - 33, 62);
    base.lineTo(WIDTH - x, 94);
    base.lineTo(WIDTH - x, 454);
    base.stroke();
  }
  for (const x of [36, 284]) {
    for (let shelf = 0; shelf < 8; shelf++) {
      const y = 117 + 41 * shelf;
      base.fillStyle = '#0d1521';
      base.fillRect(x, y, 40, 30);
      for (let cell = 0; cell < 5; cell++) {
        const variation = (shelf * 13 + cell * 7) % 11;
        base.fillStyle = variation % 3 ? '#736072' : '#b09568';
        base.fillRect(x + 3 + cell * 7, y + 8 + variation, 4, 16 - variation);
      }
      base.strokeRect(x, y, 40, 30);
    }
  }

  base.strokeStyle = bronze;
  for (const radius of [36, 52, 66]) {
    base.beginPath();
    base.ellipse(RECORD.at.x, RECORD.at.y, radius, radius * .59, 0, 0, Math.PI * 2);
    base.stroke();
  }

  return (found: boolean, activeNote: number | null) => {
    ctx.drawImage(room, 0, 0);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = found ? aqua : bronze;
    ctx.setLineDash([2, 7]);
    ctx.beginPath();
    ctx.moveTo(RECORD.at.x, RECORD.at.y - 42);
    ctx.lineTo(RECORD.returnGate.x, RECORD.returnGate.y + 35);
    if (found) ctx.stroke();
    ctx.setLineDash([]);

    const { x, y } = RECORD.returnGate;
    ctx.beginPath();
    ctx.moveTo(x - 23, y + 26);
    ctx.lineTo(x - 23, y - 7);
    ctx.arc(x, y - 7, 23, Math.PI, Math.PI * 2);
    ctx.lineTo(x + 23, y + 26);
    ctx.closePath();
    ctx.fillStyle = found ? '#27463c' : '#121620';
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#191721';
    ctx.fillRect(RECORD.at.x - 26, RECORD.at.y - 20, 52, 33);
    ctx.strokeStyle = found ? aqua : gold;
    ctx.strokeRect(RECORD.at.x - 26, RECORD.at.y - 20, 52, 33);
    ctx.fillStyle = gold;
    ctx.textAlign = 'center';
    ctx.font = '600 13px system-ui';
    ctx.fillText(RECORD.id, RECORD.at.x, RECORD.at.y + 1);

    if (found) {
      for (const [index, note] of RECORD.pulseOrder.entries()) {
        const glyphX = 90 + index * 30;
        if (note === activeNote) {
          ctx.fillStyle = '#437066';
          ctx.fillRect(glyphX - 10, 167, 20, 20);
        }
        drawPulseGlyph(ctx, note, glyphX, 177, 6.5, note === activeNote ? '#eefff8' : gold);
      }
    }
  };
}
