"""Bundle the checked local translation dictionaries. No network is required."""
import json, re, pathlib, collections
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOCALIZATION = ROOT / "localization"
def placeholders(text):
    return collections.Counter(re.findall(r'\{\{\d+\}\}', text))
def catalog(file):
    return dict(line.split('\t',1) for line in file.read_text(encoding='utf-8').splitlines() if '\t' in line)
base=catalog(LOCALIZATION/'ru.tsv')
data={'ru':base}
for path in sorted(LOCALIZATION.glob('*.json')):
    translations=json.loads(path.read_text(encoding='utf-8'))
    assert set(translations)==set(base), f"Missing or unexpected localization keys in {path.name}"
    data[path.stem]=translations
for lang, values in data.items():
    for key, value in values.items():
        assert isinstance(value,str) and value.strip(),(lang,key)
        assert placeholders(key)==placeholders(value),(lang,key,value)
assert len(data)==19, f"Expected 19 translated languages plus English, got {len(data)}"
out=ROOT/'public/i18n-data.js'
out.write_text('/* Built-in XPlain localization catalog; no API or translation service at runtime. */\nglobalThis.XPlainTranslations='+json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')+';\n',encoding='utf-8')
print(f"{len(base)} messages, {len(data)+1} languages; {out.stat().st_size:,} bytes")
