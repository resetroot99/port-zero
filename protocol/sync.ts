import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const source = resolve("protocol");
const destination = resolve("public/protocol");

function mirror(relative: string): void {
  const sourceDir = resolve(source, relative);
  const destinationDir = resolve(destination, relative);
  mkdirSync(destinationDir, { recursive: true });
  for (const entry of readdirSync(sourceDir, { withFileTypes: true })) {
    if (entry.isFile()) {
      copyFileSync(resolve(sourceDir, entry.name), resolve(destinationDir, entry.name));
    }
  }
}

mirror("schemas");
mirror("examples");
mkdirSync(resolve(destination, "decisions"), { recursive: true });
for (const file of ["README.md", "shared-reality-protocol.md", "srp-bridge.md", "CHANGELOG.md"]) {
  copyFileSync(resolve(source, file), resolve(destination, file));
}
copyFileSync(
  resolve(source, "decisions/0001-runtime-boundaries.md"),
  resolve(destination, "decisions/0001-runtime-boundaries.md"),
);
console.log(`Protocol package mirrored to ${destination}`);
