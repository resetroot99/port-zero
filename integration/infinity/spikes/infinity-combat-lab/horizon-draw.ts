import { HEIGHT, WIDTH } from './combat.ts';
import { HORIZON } from './origin-secret.ts';

export function createHorizonBackdrop(ctx: CanvasRenderingContext2D) {
  function paintPlate(revealed: boolean) {
    const plate = document.createElement('canvas');
    plate.width = WIDTH;
    plate.height = HEIGHT;
    const sky = plate.getContext('2d');
    if (!sky) throw new Error('Canvas unavailable for the first horizon');
    const background = sky.createLinearGradient(0, 10, 0, 520);
    background.addColorStop(0, '#080d21');
    background.addColorStop(.45, revealed ? '#432448' : '#182138');
    background.addColorStop(1, '#0c1721');
    sky.fillStyle = background;
    sky.fillRect(0, 0, WIDTH, HEIGHT);
    for (let i = 0; i < 140; i++) {
      const x = (i * 1793 + 3029) % 5189 / 5189 * WIDTH;
      const y = (i * 1109 + 47) % 3907 / 3907 * 285;
      sky.fillStyle = i % 9 ? '#caccff71' : '#ffe7b9';
      sky.fillRect(x, y, i % 9 ? .9 : 1.6, i % 9 ? .9 : 1.6);
    }

    sky.save();
    sky.translate(167, 253);
    sky.rotate(-.22);
    const aura = sky.createRadialGradient(0, 0, 104, 0, 0, 199);
    aura.addColorStop(0, revealed ? '#ffd09ac8' : '#838acc44');
    aura.addColorStop(1, '#a880a800');
    sky.fillStyle = aura;
    sky.fillRect(-199, -199, 398, 398);
    const planet = sky.createLinearGradient(0, -129, 0, 64);
    planet.addColorStop(0, revealed ? '#ffe5b7' : '#475375');
    planet.addColorStop(.14, revealed ? '#bc7082' : '#263753');
    planet.addColorStop(1, '#0e1626');
    sky.fillStyle = planet;
    sky.beginPath();
    sky.arc(0, 0, 124, 0, Math.PI * 2);
    sky.fill();
    for (const radius of [145, 156, 175]) {
      sky.strokeStyle = revealed ? '#e5c097a8' : '#94a9c842';
      sky.beginPath();
      sky.ellipse(0, 0, radius, radius * .19, 0, 0, Math.PI);
      sky.stroke();
    }
    sky.restore();

    sky.beginPath();
    sky.moveTo(0, 403);
    sky.lineTo(86, 384);
    sky.lineTo(132, 313);
    sky.lineTo(247, 298);
    sky.lineTo(264, 258);
    sky.lineTo(301, 258);
    sky.lineTo(360, 317);
    sky.lineTo(WIDTH, HEIGHT);
    sky.lineTo(0, HEIGHT);
    sky.closePath();
    sky.fillStyle = '#14242f';
    sky.fill();
    sky.strokeStyle = revealed ? '#c79e86' : '#4b6876';
    sky.stroke();

    return plate;
  }

  const dim = paintPlate(false);
  const dawn = paintPlate(true);
  return (revealed: boolean) => {
    ctx.drawImage(revealed ? dawn : dim, 0, 0);
    const marker = revealed ? HORIZON.shelter : HORIZON.lookout;
    ctx.save();
    ctx.translate(marker.x, marker.y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = '#ffdfac';
    ctx.fillStyle = '#613f33';
    ctx.lineWidth = 2;
    ctx.fillRect(-10, -10, 20, 20);
    ctx.strokeRect(-10, -10, 20, 20);
    ctx.fillStyle = '#ffdfac';
    ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();
  };
}
