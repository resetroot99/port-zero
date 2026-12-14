import { frontierAddress, previewFrontierProposal, type ForgePalette, type GeneratorVersion } from './frontier.ts';

type DraftRequest = Readonly<{ schemaVersion: 1; address: string; palette: ForgePalette }>;
type Provider = (request: DraftRequest, signal: AbortSignal) => Promise<unknown>;

export async function forgePreview(address: string, palette: ForgePalette, version: GeneratorVersion, provider?: Provider) {
  frontierAddress(address);
  const request = Object.freeze({ schemaVersion: 1 as const, address, palette });
  const fallback = previewFrontierProposal(request, version);
  if (!provider) return { region: fallback, source: 'offline' as const };

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const proposal = await Promise.race([
      provider(request, controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Draft timed out')), 350);
      }),
    ]);
    const region = previewFrontierProposal(proposal, version);
    if (region.address !== address) throw new Error('Draft points outside this preview');
    return { region, source: 'provider' as const };
  } catch {
    return { region: fallback, source: 'offline' as const };
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
