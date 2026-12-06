from pathlib import Path
import shutil,sys
assets=Path(sys.argv[1])/'app/src/main/assets'
html=assets/'index.html'; ui=assets/'local-first-run-ui.js'
s=ui.read_text(); h=html.read_text(); anchor="['acr-local-finance','Financeiro']"
assert s.count(anchor)==1
s=s.replace(anchor,anchor+",['acr-local-projects','Projetos Elétricos']")
for action in ('mount(section)','unmount()'):
 a='globalThis.ACRLocalFinanceUI?.'+action+';'; assert s.count(a)==1
 electrical='globalThis.ACRElectricalUI?.'+action+';'
 if action.startswith('mount'): electrical="if(session.hasPermission('ordens'))"+electrical
 s=s.replace(a,a+'\n        '+electrical)
a='<script src="local-first-run-ui.js" defer></script>'; assert h.count(a)==1
h=h.replace(a,'<script src="projetos-eletricos.js" defer></script>\n'+a)
shutil.copyfile(Path(__file__).with_name('projetos-eletricos.js'),assets/'projetos-eletricos.js');ui.write_text(s);html.write_text(h)
