set -e
cd "$(dirname "$0")"
python3 -I build.py build.md
pandoc build.md -f gfm -t html5 -s --metadata title="build — Connection Matters" --css style.css -o build.html --embed-resources
python3 - <<'PY'
import re
h=open('build.html').read()
h=re.sub(r'<header id="title-block-header">.*?</header>','',h,flags=re.S)
h=re.sub(r'<table>(\s*<thead>\s*<tr[^>]*>\s*<th[^>]*>#</th>)',r'<table class="repos">\1',h)
open('build.html','w').write(h)
PY
node pdf.js "$PWD/build.html" "$PWD/build.pdf"
cp build.md build.pdf ..
