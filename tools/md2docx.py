import re, sys, math
from docx import Document
from docx.shared import Pt, Inches, RGBColor, Emu
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.section import WD_ORIENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

SRC, OUT = sys.argv[1], sys.argv[2]
PLUM = RGBColor(0x4E,0x27,0x48); HDR_FILL="4E2748"; ALT_FILL="F7F4EF"
lines = open(SRC, encoding="utf-8").read().splitlines()

doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Inches(8.27), Inches(11.69)
for side in ("left_margin","right_margin"): setattr(sec, side, Inches(0.7))
sec.top_margin = sec.bottom_margin = Inches(0.8)
USABLE = sec.page_width - sec.left_margin - sec.right_margin

st = doc.styles
st["Normal"].font.name = "Calibri"; st["Normal"].font.size = Pt(10.5)
st["Normal"].element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")
st["Normal"].paragraph_format.space_after = Pt(5)
for lvl, size in ((1,22),(2,16),(3,12.5),(4,11)):
    h = st[f"Heading {lvl}"]; h.font.name="Calibri"; h.font.size=Pt(size); h.font.bold=True
    h.font.color.rgb = PLUM
    rpr = h.element.get_or_add_rPr(); rf = rpr.find(qn("w:rFonts"))
    if rf is None: rf = OxmlElement("w:rFonts"); rpr.append(rf)
    for a in ("w:ascii","w:hAnsi","w:eastAsia","w:cs"): rf.set(qn(a),"Calibri")
    h.paragraph_format.space_before = Pt(14 if lvl<=2 else 10); h.paragraph_format.space_after = Pt(6)
    h.paragraph_format.keep_with_next = True

INLINE = re.compile(r'(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)')
def add_runs(par, text, size=None, bold=False, color=None):
    for tok in INLINE.split(text):
        if not tok: continue
        if tok.startswith("**") and tok.endswith("**"): r = par.add_run(tok[2:-2]); r.bold=True
        elif tok.startswith("`") and tok.endswith("`"):
            r = par.add_run(tok[1:-1]); r.font.name="Consolas"
            r._element.rPr.rFonts.set(qn("w:eastAsia"),"Consolas")
        elif tok.startswith("*") and tok.endswith("*") and len(tok)>2: r = par.add_run(tok[1:-1]); r.italic=True
        else: r = par.add_run(tok)
        if bold: r.bold = True
        if size: r.font.size = size
        if color: r.font.color.rgb = color

def shade(cell, fill):
    tcPr = cell._element.get_or_add_tcPr(); s = OxmlElement("w:shd")
    s.set(qn("w:val"),"clear"); s.set(qn("w:color"),"auto"); s.set(qn("w:fill"),fill); tcPr.append(s)

def field(par, instr):
    for kind, txt in (("begin",None),("instr",instr),("separate",None),("text","1"),("end",None)):
        r = par.add_run()
        if kind=="instr":
            it = OxmlElement("w:instrText"); it.set(qn("xml:space"),"preserve"); it.text=txt; r._element.append(it)
        elif kind=="text": r.text = txt
        else:
            fc = OxmlElement("w:fldChar"); fc.set(qn("w:fldCharType"),kind); r._element.append(fc)

def split_row(l):
    l = l.strip()
    if l.startswith("|"): l=l[1:]
    if l.endswith("|"): l=l[:-1]
    return [c.strip() for c in l.split("|")]

def add_table(rows):
    header, body = rows[0], rows[1:]
    n = len(header)
    plain = lambda s: re.sub(r'[*`]','',s)
    avg = [max(4, sum(len(plain(r[i])) if i<len(r) else 0 for r in rows)/len(rows)) for i in range(n)]
    hdrlen = [len(h) for h in header]
    w = [max(math.sqrt(a)*1.0, math.sqrt(hl)*0.8) for a,hl in zip(avg,hdrlen)]
    tot = sum(w); widths = [int(USABLE*x/tot) for x in w]
    small = n >= 5
    fs = Pt(8) if small else Pt(9)
    t = doc.add_table(rows=1+len(body), cols=n)
    t.style = "Table Grid"; t.alignment = WD_TABLE_ALIGNMENT.CENTER; t.autofit = False
    for ri, r in enumerate([header]+body):
        row = t.rows[ri]
        if ri==0:
            trPr = row._tr.get_or_add_trPr(); th = OxmlElement("w:tblHeader"); th.set(qn("w:val"),"true"); trPr.append(th)
        for ci in range(n):
            c = row.cells[ci]; c.width = widths[ci]
            txt = r[ci] if ci < len(r) else ""
            p = c.paragraphs[0]; p.paragraph_format.space_after = Pt(1); p.paragraph_format.space_before = Pt(1)
            if ri==0:
                add_runs(p, txt, size=fs, bold=True, color=RGBColor(0xFF,0xFF,0xFF)); shade(c, HDR_FILL)
            else:
                add_runs(p, txt, size=fs)
                if ri % 2 == 0: shade(c, ALT_FILL)
    # grid col widths
    grid = t._tbl.tblGrid
    for gc, wd in zip(grid.findall(qn("w:gridCol")), widths): gc.set(qn("w:w"), str(int(wd/635)))
    tblPr = t._tbl.tblPr
    tw = tblPr.find(qn("w:tblW"))
    if tw is None: tw = OxmlElement("w:tblW"); tblPr.append(tw)
    tw.set(qn("w:type"),"dxa"); tw.set(qn("w:w"), str(int(sum(widths)/635)))
    doc.add_paragraph().paragraph_format.space_after = Pt(2)

# ---- title page: everything before first "## "
first_h2 = next(i for i,l in enumerate(lines) if l.startswith("## "))
title_lines = lines[:first_h2]; body_lines = lines[first_h2:]

for _ in range(5): doc.add_paragraph()
def render(block, title_mode=False):
    i = 0
    while i < len(block):
        l = block[i]
        if not l.strip(): i += 1; continue
        if l.startswith("|"):
            rows=[]
            while i < len(block) and block[i].startswith("|"):
                if not re.match(r'^\|\s*:?-{2,}', block[i]): rows.append(split_row(block[i]))
                i += 1
            add_table(rows); continue
        m = re.match(r'^(#{1,4}) (.*)', l)
        if m:
            lvl = len(m.group(1)); txt = m.group(2)
            if title_mode and lvl==1:
                p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                r = p.add_run(txt); r.bold=True; r.font.size=Pt(30); r.font.color.rgb=PLUM
            else:
                doc.add_heading(txt.replace("**",""), level=lvl)
            i += 1; continue
        m = re.match(r'^(\s*)[-*] (.*)', l)
        if m:
            p = doc.add_paragraph(style="List Bullet"); add_runs(p, m.group(2)); p.paragraph_format.space_after=Pt(2); i+=1; continue
        m = re.match(r'^(\d+)\. (.*)', l)
        if m:
            p = doc.add_paragraph(); p.paragraph_format.left_indent=Inches(0.3); p.paragraph_format.first_line_indent=Inches(-0.25)
            p.paragraph_format.space_after=Pt(3)
            add_runs(p, f"{m.group(1)}.  " + m.group(2)); i+=1; continue
        p = doc.add_paragraph()
        if title_mode:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            if l.startswith("**") and l.endswith("**"):
                add_runs(p, l, size=Pt(15), color=PLUM)
            else:
                p.alignment = WD_ALIGN_PARAGRAPH.LEFT; add_runs(p, l)
        else:
            add_runs(p, l)
        i += 1

render(title_lines, title_mode=True)
doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
h = doc.add_paragraph(); r = h.add_run("Contents"); r.bold=True; r.font.size=Pt(18); r.font.color.rgb=PLUM
tp = doc.add_paragraph()
for kind, txt in (("begin",None),("instr",'TOC \\o "1-3" \\h \\z \\u'),("separate",None),("text","Right-click and choose Update Field to build the table of contents."),("end",None)):
    rr = tp.add_run()
    if kind=="instr":
        it=OxmlElement("w:instrText"); it.set(qn("xml:space"),"preserve"); it.text=txt; rr._element.append(it)
    elif kind=="text": rr.text=txt
    else:
        fc=OxmlElement("w:fldChar"); fc.set(qn("w:fldCharType"),kind); rr._element.append(fc)
doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
render(body_lines)

# header / footer
sec.different_first_page_header_footer = True
hp = sec.header.paragraphs[0]; hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
hr = hp.add_run("DentaCarve (working name) — Business Requirements Document — v0.1 Draft"); hr.font.size=Pt(8); hr.font.color.rgb=RGBColor(0x80,0x80,0x80)
fp = sec.footer.paragraphs[0]; fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
for t in ("Page ",): r=fp.add_run(t); r.font.size=Pt(8)
field(fp, "PAGE"); r=fp.add_run(" of "); r.font.size=Pt(8); field(fp, "NUMPAGES")
for r in fp.runs: r.font.size=Pt(8)

# ask Word to refresh fields (TOC) on open
settings = doc.settings.element
uf = OxmlElement("w:updateFields"); uf.set(qn("w:val"),"true")
AFTER = {"hdrShapeDefaults","footnotePr","endnotePr","compat","docVars","rsids","mathPr","attachedSchema","themeFontLang","clrSchemeMapping","doNotIncludeSubdocsInStats","doNotAutoCompressPictures","forceUpgrade","captions","readModeInkLockDown","smartTagType","schemaLibrary","shapeDefaults","doNotEmbedSmartTags","decimalSymbol","listSeparator"}
tgt = next((ch for ch in settings if ch.tag.split('}')[-1] in AFTER), None)
if tgt is not None: tgt.addprevious(uf)
else: settings.append(uf)
doc.core_properties.title = "DentaCarve (working name) — Business Requirements Document v0.1"
doc.core_properties.author = "Founder"
doc.save(OUT); print("saved", OUT)
