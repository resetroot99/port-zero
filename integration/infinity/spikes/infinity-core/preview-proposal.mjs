import { createHash } from 'node:crypto';
import { previewFrontierProposal } from './frontier.ts';

const chunks = [];
let size = 0;
try {
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 2048) throw new Error('World proposal exceeds 2 KiB');
    chunks.push(chunk);
  }
  const draft = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const region = previewFrontierProposal(draft);
  const digest = createHash('sha256').update(JSON.stringify(region)).digest('hex');
  console.log(JSON.stringify({ kind: 'isolated-frontier-preview', sha256: digest, region }, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'World proposal could not be validated');
  process.exitCode = 1;
}
