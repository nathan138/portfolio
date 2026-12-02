// Lance un script Python dans Blender, en arrière-plan.
// Usage : node tools/blender.mjs <script.py> [arguments…]   (variable BLENDER pour forcer le chemin)
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';

const root = 'C:/Program Files/Blender Foundation';
const exe = process.env.BLENDER || (existsSync(root)
  ? readdirSync(root).sort().reverse().map((d) => `${root}/${d}/blender.exe`).find(existsSync) : null);
if (!exe) { console.error('Blender introuvable : installe-le, ou définis BLENDER=chemin\vers\blender.exe'); process.exit(1); }
const [script, ...rest] = process.argv.slice(2);
const r = spawnSync(exe, ['-b', '--factory-startup', '-P', script, '--', ...rest], { encoding: 'utf8' });
const out = (r.stdout || '') + (r.stderr || '');
out.split('\n').filter((l) => /SILHOUETTE|PERSO|Error|error|Traceback|File "/.test(l)).forEach((l) => console.log(l));
process.exit(r.status ?? 1);
