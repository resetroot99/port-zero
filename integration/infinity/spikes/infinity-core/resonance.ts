export const RESONANCE_NOTES = ['ring', 'pair', 'triangle', 'diamond', 'cross', 'hexagon', 'star'] as const;
export type ResonanceNote = typeof RESONANCE_NOTES[number];

// This machine emits only simulated notes. It has no external commands or effects.
export function runResonance(program: string): ResonanceNote[] {
  if (typeof program !== 'string' || program.length > 64) throw new Error('Beacon program exceeds its budget');
  const steps = program.trim().split(/\r?\n/);
  if (steps.length !== 3) throw new Error('The beacon takes exactly three pulses');
  return steps.map(step => {
    const match = /^EMIT (ring|pair|triangle|diamond|cross|hexagon|star)$/.exec(step.trim());
    if (!match) throw new Error('The beacon can only emit a known note');
    return match[1] as ResonanceNote;
  });
}

export function beaconMotif(baseNote: number): ResonanceNote[] {
  return [0, 2, 5].map(offset => RESONANCE_NOTES[(baseNote + offset) % RESONANCE_NOTES.length]);
}
