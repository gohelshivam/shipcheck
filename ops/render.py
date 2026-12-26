"""Build the single console-uploadable CloudFormation template using only Python 3."""
from pathlib import Path
import sys
from textwrap import indent

ops = Path(__file__).resolve().parent
root = ops.parent
target = root / 'shipcheck-stack.yaml'
parts = [(ops / 'bootstrap.sh').read_text(encoding='utf-8').rstrip(),
         'install -d -m 0750 /opt/shipcheck']
for filename, source in [('compose.yaml', ops / 'compose.ec2.yaml'), ('deploy.sh', ops / 'deploy.sh')]:
    content = source.read_text(encoding='utf-8').rstrip()
    parts.extend([f"cat > /opt/shipcheck/{filename} <<'SHIPCHECK_FILE'", content, 'SHIPCHECK_FILE'])
parts.append('chmod 0750 /opt/shipcheck/deploy.sh')
install = '\n'.join(parts)
if len(install.encode()) > 15500:
    raise SystemExit('Startup script is too large for EC2 user data')
template = (ops / 'stack.template').read_text(encoding='utf-8')
result = template.replace('@@INSTALL@@', indent(install, ' ' * 18))
if '--check' in sys.argv:
    if not target.exists() or target.read_text(encoding='utf-8') != result:
        raise SystemExit('Run python3 ops/render.py and commit shipcheck-stack.yaml')
    print('The stack matches the Compose and EC2 files.')
else:
    target.write_text(result, encoding='utf-8')
    print(f'Wrote {target.name}')
