import { HEIGHT, WIDTH, type Point } from './combat.ts';
import { gatePowered, receiverPowered, RELAY, type Relay } from './relay.ts';

const tau = Math.PI * 2;
const ice = '#94efe7';
const gold = '#f7d89b';
const dormant = '#608990';

export function createRelayBackdrop(ctx: CanvasRenderingContext2D) {
  const plate = document.createElement('canvas');
  plate.width = WIDTH;
  plate.height = HEIGHT;
  const base = plate.getContext('2d');
  if (!base) throw new Error('Canvas unavailable for the relay');
  const glow = base.createRadialGradient(181, 243, 8, 181, 243, 320);
  glow.addColorStop(0, '#173a40');
  glow.addColorStop(.6, '#0b212b');
  glow.addColorStop(1, '#071118');
  base.fillStyle = glow;
  base.fillRect(0, 0, WIDTH, HEIGHT);
  base.translate(180, 260);
  base.strokeStyle = '#90c5c237';
  for (const radius of [93, 115, 142, 157]) {
    base.beginPath();
    base.arc(0, 0, radius, 0, tau);
    base.stroke();
  }
  for (let index = 0; index < 72; index++) {
    const angle = tau * index / 72;
    const length = index % 6 ? 6 : 16;
    base.beginPath();
    base.moveTo(Math.cos(angle) * (142 - length), Math.sin(angle) * (142 - length));
    base.lineTo(Math.cos(angle) * 142, Math.sin(angle) * 142);
    base.stroke();
  }
  base.strokeStyle = '#8ec5b54c';
  base.strokeRect(-164, -242, 328, 510);
  base.strokeRect(-154, -232, 308, 490);

  function route(from: Point, to: Point, powered: boolean) {
    ctx.beginPath();
    ctx.setLineDash(powered ? [] : [3, 6]);
    ctx.strokeStyle = powered ? ice : dormant;
    ctx.lineWidth = powered ? 3 : 1.4;
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function ring(at: Point, bearing: number, color: string, label: string) {
    ctx.fillStyle = '#0c2630';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(at.x, at.y, 24, 0, tau);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(bearing * Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(8, -5);
    ctx.lineTo(3, -5);
    ctx.lineTo(3, 10);
    ctx.lineTo(-3, 10);
    ctx.lineTo(-3, -5);
    ctx.lineTo(-8, -5);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
    ctx.font = 'bold 11px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#d8ebdf';
    ctx.fillText(label, at.x, at.y + 43);
  }

  function diamond(at: Point, radius: number, color: string) {
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = color;
    ctx.fillStyle = '#10282e';
    ctx.lineWidth = 2;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    ctx.strokeRect(-radius, -radius, radius * 2, radius * 2);
    ctx.fillStyle = color;
    ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();
  }

  return (relay: Relay) => {
    ctx.drawImage(plate, 0, 0);
    const received = receiverPowered(relay);
    const open = gatePowered(relay);
    route(RELAY.source, RELAY.receiver, received);
    route(RELAY.receiver, RELAY.gate, open);
    ring(RELAY.source, relay.source, relay.hasInterpreter ? gold : dormant, 'SOURCE');
    ring(RELAY.receiver, relay.receiver, received ? ice : dormant, 'RECEIVER');
    diamond(RELAY.gate, 17, open ? gold : dormant);
    if (!relay.hasInterpreter) diamond(RELAY.interpreter, 13, gold);
  };
}
