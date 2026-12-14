export function drawPulseGlyph(ctx: CanvasRenderingContext2D, note: number, x: number, y: number, size: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.35;

  function polygon(sides: number, innerRadius = 1) {
    for (let index = 0; index < sides; index++) {
      const angle = index * Math.PI * 2 / sides - Math.PI / 2;
      const radius = size * (index % 2 ? innerRadius : 1);
      if (index === 0) ctx.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      else ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    ctx.closePath();
  }

  ctx.beginPath();
  switch (note) {
    case 0: ctx.arc(0, 0, size * .78, 0, Math.PI * 2); break;
    case 1:
      ctx.arc(-size * .43, 0, size * .46, 0, Math.PI * 2);
      ctx.moveTo(size * .89, 0);
      ctx.arc(size * .43, 0, size * .46, 0, Math.PI * 2);
      break;
    case 2: polygon(3); break;
    case 3: polygon(4); break;
    case 4:
      ctx.moveTo(-size, 0);
      ctx.lineTo(size, 0);
      ctx.moveTo(0, -size);
      ctx.lineTo(0, size);
      break;
    case 5: polygon(6); break;
    case 6: polygon(10, .44); break;
  }
  ctx.stroke();
  ctx.restore();
}
