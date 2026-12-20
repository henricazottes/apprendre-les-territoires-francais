# Complète les imports « #lib/… » avec leur extension (les imports de sous-chemin l'exigent).
import glob, os, re
for f in glob.glob('src/**/*', recursive=True) + glob.glob('tests/**/*', recursive=True):
    if not f.endswith(('.ts', '.svelte')): continue
    s = open(f).read()
    def fixe(m):
        x = m.group(1)
        if os.path.isfile(f'src/lib/{x}'): return m.group(0)
        if os.path.exists(f'src/lib/{x}.ts'): return f"'#lib/{x}.ts'"
        if os.path.exists(f'src/lib/{x}/index.ts'): return f"'#lib/{x}/index.ts'"
        print('introuvable', f, x); return m.group(0)
    t = re.sub(r"'#lib/([^']+)'", fixe, s)
    if t != s: open(f, 'w').write(t)
