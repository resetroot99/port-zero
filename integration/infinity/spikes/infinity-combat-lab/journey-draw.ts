import { HEIGHT, WIDTH, type Point } from './combat.ts';
import { RECORD } from './archive.ts';
import { BEAT_TICKS, CHAIN_NODES, currentNote, ESCAPE_GATE, GRAVITY_WELL, journeySignal, LUMEN_SPARK, ORIGIN_RELAY, type Journey } from './journey.ts';
import { drawPulseGlyph } from './pulse-glyph.ts';

export function createJourneyOverlay(arena: HTMLElement) {
  const layer = document.createElement('canvas');
  layer.width = WIDTH;
  layer.height = HEIGHT;
  layer.className = 'journey-overlay';
  layer.setAttribute('aria-hidden', 'true');
  arena.insertBefore(layer, arena.querySelector('.arena-corners'));
  const context = layer.getContext('2d');
  if (!context) throw new Error('Canvas unavailable for Journey signals');
  const ctx = context;

  function circle(point: Point, radius: number, stroke: string, fill?: string) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }

  function shard(point: Point, size: number, color: string) {
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(Math.PI / 4);
    ctx.shadowBlur = 15;
    ctx.shadowColor = color;
    ctx.fillStyle = color;
    ctx.fillRect(-size, -size, size * 2, size * 2);
    ctx.restore();
  }

  function blackHole(elapsed: number) {
    const { x, y } = GRAVITY_WELL;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(elapsed / 75);
    const glow = ctx.createRadialGradient(0, 0, 28, 0, 0, 111);
    glow.addColorStop(0, '#06070b');
    glow.addColorStop(.38, '#381d4599');
    glow.addColorStop(1, '#17132100');
    ctx.fillStyle = glow;
    ctx.fillRect(-111, -111, 222, 222);
    ctx.lineWidth = 2;
    for (const radius of [46, 65, 89]) {
      ctx.beginPath();
      ctx.ellipse(0, 0, radius, radius * .72, radius / 180, 0, Math.PI * 1.72);
      ctx.strokeStyle = radius === 46 ? '#f04d668a' : '#8064ff66';
      ctx.stroke();
    }
    circle({ x: 0, y: 0 }, 31, '#f04d66', '#06070b');
    ctx.restore();

    ctx.lineWidth = 2;
    const route = [ESCAPE_GATE, { x: 287, y: 175 }, { x: 300, y: 324 }, { x: 225, y: 474 }];
    ctx.setLineDash([3, 7]);
    ctx.beginPath();
    route.forEach(({ x, y }, index) => index === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
    ctx.strokeStyle = '#5ee7e779';
    ctx.stroke();
    ctx.setLineDash([]);
    circle(ESCAPE_GATE, 20, '#5ee7e7', '#5ee7e725');
    shard(ESCAPE_GATE, 6, '#f7e6bd');
  }

  function alignOrigin(journey: Journey, note: number | null) {
    const { progress } = journey.alignment;
    const aligned = RECORD.pulseOrder.slice(0, progress);
    ctx.strokeStyle = '#83f9dbab';
    ctx.beginPath();
    for (const [index, id] of aligned.entries()) {
      const at = ORIGIN_RELAY.nodes[id];
      if (index === 0) ctx.moveTo(at.x, at.y);
      else ctx.lineTo(at.x, at.y);
    }
    ctx.stroke();
    for (const [index, at] of ORIGIN_RELAY.nodes.entries()) {
      const lit = aligned.includes(index) || index === note;
      circle(at, 21, lit ? '#8cebdc' : '#c6a66c91', lit ? '#183c40' : '#12202d');
      drawPulseGlyph(ctx, index, at.x, at.y, 10, lit ? '#f8fff2' : '#f7e6bd');
    }
    const open = progress === RECORD.pulseOrder.length;
    const marker = open ? ORIGIN_RELAY.passage : ORIGIN_RELAY.console;
    circle(marker, open ? 24 : 14, '#f7e6bd', '#286d6559');
    if (open) circle(marker, 30, '#8cebdc80');
    shard(marker, 4, '#f7e6bd');
  }

  return (journey: Journey) => {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.lineWidth = 1.4;

    if (journey.stage === 'awakening') {
      ctx.fillStyle = `rgba(6, 7, 11, ${Math.max(0, .94 - journey.elapsed / 81)})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      if (!journey.lumenMet) {
        const radius = Math.min(66, 6 + journey.elapsed * .55);
        circle(LUMEN_SPARK, radius, '#5ee7e74d');
        shard(LUMEN_SPARK, 4, '#f7e6bd');
      }
    }

    if (journey.stage === 'awakening' && journey.started) {
      for (const spark of journey.sparks) {
        if (spark.state === 'hostile') {
          circle(spark, 8, '#f04d6699', '#f04d6634');
          shard(spark, 3, '#f04d66');
        } else if (spark.state === 'energy') {
          circle(spark, 6, '#f7e6bdcc');
          shard(spark, 3, '#f7e6bd');
        }
      }
    }
    if (journey.evolved && journey.stage !== 'echo') {
      circle(journey.combat.player, 17, '#f7e6bda0');
      circle(journey.combat.player, 20, '#f7e6bd3a');
    }
    if (journey.stage === 'chain') {
      CHAIN_NODES.forEach((node, index) => {
        const lit = index < journey.litNodes;
        circle(node, 13, lit ? '#5ee7e7' : '#c6a66c99', lit ? '#5ee7e74b' : '#171321');
        shard(node, 4, lit ? '#f7e6bd' : '#c6a66c');
        if (index > 0 && lit) {
          ctx.beginPath();
          ctx.moveTo(CHAIN_NODES[index - 1].x, CHAIN_NODES[index - 1].y);
          ctx.lineTo(node.x, node.y);
          ctx.strokeStyle = '#5ee7e7';
          ctx.stroke();
        }
      });
    }

    if (journey.stage === 'escape') blackHole(journey.elapsed);
    if (journey.lumenMet) {
      const at = { x: Math.max(12, journey.combat.player.x - 19), y: journey.combat.player.y + 17 };
      circle(at, 9, '#f7e6bd70');
      shard(at, 3.5, '#f7e6bd');
    }

    const signal = journeySignal(journey);
    if (journey.stage === 'origin-return') alignOrigin(journey, signal ? currentNote(signal) : null);
    if (journey.stage !== 'archive' && journey.stage !== 'origin-return' &&
        signal && signal.offset >= 0 && signal.offset < signal.sequence.length * BEAT_TICKS) {
      const note = currentNote(signal);
      const center = journey.stage === 'awakening' ? LUMEN_SPARK : journey.combat.guardian;
      if (note !== null) circle(center, 40 + (signal.offset % BEAT_TICKS), '#f7e6bd65');
      for (let index = 0; index < 7; index++) {
        const point = { x: 108 + index * 24, y: 104 };
        if (note === index) circle(point, 10, '#5ee7e7', '#5ee7e725');
        drawPulseGlyph(ctx, index, point.x, point.y, 6, note === index ? '#f7fffa' : signal.sequence.includes(index) ? '#f7e6bd' : '#657a83');
      }
    }
  };
}
