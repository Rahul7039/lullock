// Lullock — the hand-in program.
//
// The game itself lives in game/ next to this file: plain static files that a
// desktop browser opens offline (game/index.html plus its ES modules, no
// library, no network request). This program's only job is to hand that game
// in. It copies game/ and screenshots/ into the output folder the grader
// provides — /output inside the grader, or wherever MAKEFUN_OUTPUT_DIR
// points when run locally — and then asks the vendored make.fun library to
// write /output/dossier.json, the summary the judge reads.
//
// Run it locally like this:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// It needs nothing beyond the Node 22 standard library, and it writes
// nothing anywhere else. If the dossier library refuses the entry (a file
// over a cap, a bad screenshot name, a missing index.html...), this program
// prints every refusal it can find on its own pass over the copied tree,
// then exits 1, so the problem is visible before anything is submitted.

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

// Where this file sits is the repository root; where the hand-in goes is the
// grader's /output, or MAKEFUN_OUTPUT_DIR when run by hand.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const handInDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the house gate holds this entry to (from the competition's
// gate.json): the dossier text at most 160 KiB, at most 4 screenshots of at
// most 256 KiB each, game/ at most 993 files and directories totalling at
// most 48 MiB, and no path under game/ longer than 1,000 bytes.
const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Copy the game in whole, then the screenshots beside it (the screenshots
// folder is created even when the repository has none yet, so the library
// always finds it).
mkdirSync(handInDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(handInDir, 'game'), { recursive: true });
mkdirSync(join(handInDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(handInDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(handInDir, 'dossier.json'), buildDossier(handInDir, limits));
} catch (caught) {
  if (!(caught instanceof DossierError)) throw caught;
  // buildDossier stops at the first thing it refuses; run a second, fuller
  // pass of our own and print everything that is wrong, so a local run
  // shows the whole list at once instead of one refusal at a time.
  console.error(refusalSummary(handInDir, limits, caught));
  process.exitCode = 1;
}

// ---------------------------------------------------------------------------
// The fuller pass: every way the copied tree can break the gate's caps.
//
// buildDossier already refuses the entry, so this pass only explains why. It
// walks game/ and screenshots/ the same way the library does, but collects
// all the problems instead of stopping at the first, and it reads nothing
// but directory listings and the first eight bytes of each screenshot.
// ---------------------------------------------------------------------------

/** One entry found while walking a directory tree. */
type WalkedEntry = {
  /** Path relative to the walked root, with '/' separators. */
  rel: string;
  /** 'file' | 'dir' | anything else (a symlink, a socket...). */
  kind: 'file' | 'dir' | 'other';
  /** Size in bytes, for files. */
  size: number;
};

/** Recursively list every entry under `root`, depth-first. */
function walkTree(root: string, rel = ''): WalkedEntry[] {
  const found: WalkedEntry[] = [];
  let names: string[];
  try {
    names = readdirSync(rel === '' ? root : join(root, rel));
  } catch {
    return found;
  }
  for (const name of names) {
    const childRel = rel === '' ? name : `${rel}/${name}`;
    let stat;
    try {
      stat = lstatSync(join(root, childRel));
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      found.push({ rel: childRel, kind: 'dir', size: 0 });
      found.push(...walkTree(root, childRel));
    } else if (stat.isFile()) {
      found.push({ rel: childRel, kind: 'file', size: stat.size });
    } else {
      found.push({ rel: childRel, kind: 'other', size: 0 });
    }
  }
  return found;
}

/** Numbers with thousands separators, for readable cap messages. */
const grouped = (value: number): string => value.toLocaleString('en-US');

/** The first bytes of a file, for telling a PNG from a JPEG. */
function headBytes(path: string, count: number): Buffer {
  const buf = Buffer.alloc(count);
  const fd = openSync(path, 'r');
  try {
    readSync(fd, buf, 0, count, 0);
  } finally {
    closeSync(fd);
  }
  return buf;
}

/**
 * Every problem with the game/ tree inside `outDir`, as one line each:
 * paths over the byte cap, too many entries, too many bytes in all, a
 * missing or oversized index.html, a symlink or special file.
 */
function gameProblems(outDir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const treeRoot = join(outDir, 'game');
  if (!existsSync(treeRoot) || !lstatSync(treeRoot).isDirectory()) {
    return ['game/ is missing or is not a directory (it holds the static files, with index.html at its root)'];
  }
  const entries = walkTree(treeRoot);
  const maxPath = caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;
  const overlong = entries.filter((e) => Buffer.byteLength(e.rel) > maxPath);
  for (const e of overlong.slice(0, 5)) {
    problems.push(`cap: game/${e.rel} has a path of ${grouped(Buffer.byteLength(e.rel))} bytes (at most ${grouped(maxPath)})`);
  }
  if (overlong.length > 5) {
    problems.push(`cap: ... and ${grouped(overlong.length - 5)} more paths under game/ over ${grouped(maxPath)} bytes`);
  }
  const files = entries.filter((e) => e.kind === 'file');
  const dirs = entries.filter((e) => e.kind === 'dir');
  const maxCount = caps.game_max_files ?? Infinity;
  if (entries.length > maxCount) {
    const perTop = new Map<string, number>();
    for (const e of entries) {
      const top = e.rel.split('/')[0]!;
      perTop.set(top, (perTop.get(top) ?? 0) + 1);
    }
    const busiest = [...perTop].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([top, n]) => `game/${top}/ (${grouped(n)})`);
    problems.push(`cap: game/ holds ${grouped(entries.length)} files and directories (at most ${grouped(maxCount)})${busiest.length > 0 ? `; most under ${busiest.join(', ')}` : ''}`);
  }
  const maxBytes = caps.game_max_bytes ?? Infinity;
  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  if (totalBytes > maxBytes) {
    const biggest = [...files].sort((a, b) => b.size - a.size).slice(0, 3).map((f) => `game/${f.rel} (${grouped(f.size)} bytes)`);
    problems.push(`cap: game/'s files total ${grouped(totalBytes)} bytes (at most ${grouped(maxBytes)}); largest: ${biggest.join(', ')}`);
  }
  for (const e of entries.filter((e) => e.kind === 'other')) {
    problems.push(`game/${e.rel} is a symbolic link or special file (game/ holds plain files and directories only)`);
  }
  if (dirs.some((d) => d.rel === 'index.html')) {
    problems.push('game/index.html is a directory, not the page');
  } else {
    const index = files.find((f) => f.rel === 'index.html');
    if (index === undefined) {
      problems.push("game/index.html is missing (the page a browser opens, at game/'s root)");
    } else if (index.size > INDEX_HTML_MAX_BYTES) {
      problems.push(`cap: game/index.html is ${grouped(index.size)} bytes (at most ${grouped(INDEX_HTML_MAX_BYTES)})`);
    }
  }
  return problems;
}

/**
 * Every problem with screenshots/ inside `outDir`: a missing folder, no
 * image at all, too many images, a bad name, an oversized file, or a file
 * that is neither PNG nor JPEG.
 */
function screenshotProblems(outDir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const shotsRoot = join(outDir, 'screenshots');
  if (!existsSync(shotsRoot) || !lstatSync(shotsRoot).isDirectory()) {
    return ['screenshots/ is missing or is not a directory (it holds the PNG or JPEG screenshots, the first by name the cover)'];
  }
  let names: string[];
  try {
    names = readdirSync(shotsRoot).filter((name) => !name.startsWith('.') && lstatSync(join(shotsRoot, name)).isFile()).sort();
  } catch {
    return ['screenshots/ cannot be read'];
  }
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShot = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (names.length === 0) {
    problems.push('screenshots/ holds no image (the first by name is the cover)');
  }
  if (names.length > maxShots) {
    problems.push(`cap: screenshots/ has ${grouped(names.length)} files (at most ${grouped(maxShots)}): ${names.join(', ')}`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of names) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const size = lstatSync(join(shotsRoot, name)).size;
    if (size > maxShot) {
      problems.push(`cap: screenshots/${name} is ${grouped(size)} bytes (at most ${grouped(maxShot)})`);
    }
    const head = headBytes(join(shotsRoot, name), 8);
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) {
      problems.push(`screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images; keep a file such as shots.json beside it)`);
    }
  }
  return problems;
}

/**
 * The stderr text when buildDossier refuses: every problem the fuller pass
 * found, then the library's own words for the first one it met.
 */
function refusalSummary(outDir: string, caps: DossierCaps, err: Error): string {
  let problems: string[] = [];
  try {
    problems = [...gameProblems(outDir, caps), ...screenshotProblems(outDir, caps)];
  } catch {
    // A file vanished mid-walk: the library's own words below still say why.
  }
  if (problems.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  const count = problems.length === 1 ? '1 reason' : `${problems.length} reasons`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${count}):`,
    ...problems.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
