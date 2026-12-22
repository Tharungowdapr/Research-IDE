"""
Document Export Utilities — DOCX, PDF (fpdf2), and PPTX generation for IEEE-format papers.
"""

import io
import re
import base64
import binascii
import unicodedata
from threading import Lock
from typing import Dict
from docx import Document
from docx.shared import Pt, Cm, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.section import WD_SECTION
from docx.oxml.ns import nsdecls
from docx.oxml import parse_xml
from docx.oxml.ns import qn


PAPER_LAYOUTS = {"ieee", "journal", "apa"}
DISPLAY_MATH = re.compile(r"\\\[([\s\S]*?)\\\]|\$\$([\s\S]*?)\$\$")
INLINE_MATH = re.compile(r"\\\((.*?)\\\)|(?<!\$)\$([^$\n]+)\$(?!\$)")
_math_lock = Lock()


def _readable_math(expression):
    from pylatexenc.latex2text import LatexNodes2Text

    text = LatexNodes2Text().latex_to_text(expression).strip()
    text = re.sub(r"[\U0001d400-\U0001d7ff]", lambda match: unicodedata.normalize("NFKC", match.group()), text)
    return text.replace("⊙", " (elementwise product) ")


def _plain_prose(text):
    text = INLINE_MATH.sub(lambda match: _readable_math(match.group(1) or match.group(2)), text)
    text = re.sub(r"\*\*(.+?)\*\*|__(.+?)__", lambda match: match.group(1) or match.group(2), text)
    text = re.sub(r"(?<!\*)\*([^*\n]+)\*(?!\*)", r"\1", text)
    return re.sub(r"(?m)^\s{0,3}#{1,6}\s+", "", text)


def _manuscript_blocks(content):
    offset = 0
    for match in DISPLAY_MATH.finditer(content):
        prose = _plain_prose(content[offset:match.start()])
        yield from ((paragraph.strip(), False) for paragraph in prose.split("\n\n") if paragraph.strip())
        yield match.group(1) or match.group(2), True
        offset = match.end()
    prose = _plain_prose(content[offset:])
    yield from ((paragraph.strip(), False) for paragraph in prose.split("\n\n") if paragraph.strip())


def _equation_image(expression):
    from PIL import Image
    from matplotlib.font_manager import FontProperties
    from matplotlib.mathtext import math_to_image

    expression = " ".join(expression.split())
    if not expression or len(expression) > 1600:
        return None
    expression = re.sub(r"\\(?:big|Big|bigg|Bigg)[lr]?(?![a-zA-Z])", "", expression)
    buffer = io.BytesIO()
    try:
        with _math_lock:
            math_to_image(f"${expression}$", buffer, prop=FontProperties(size=12), dpi=160, format="png")
        image_bytes = buffer.getvalue()
        with Image.open(io.BytesIO(image_bytes)) as image:
            return image_bytes, image.width, image.height
    except (ValueError, RuntimeError):
        return None


def paper_layout(report: Dict, selected: str | None = None) -> str:
    layout = selected or report.get("paper_layout") or "ieee"
    return layout if isinstance(layout, str) and layout in PAPER_LAYOUTS else "ieee"


def _figure_section(sections):
    return next(
        (index for index, section in enumerate(sections)
         if re.search(r"\b(methods?|methodology|experimental setup)\b", section.get("heading") or "", re.I)),
        len(sections) - 1,
    )


def _reference_line(reference, index):
    if not isinstance(reference, dict):
        text = str(reference)
        return text if re.match(r"^\[\d+\]", text) else f"[{index}] {text}"
    authors = reference.get("authors")
    if isinstance(authors, list):
        authors = ", ".join(str(author) for author in authors)
    venue = reference.get("venue") or ""
    provider_names = {"openalex": "OpenAlex", "semantic_scholar": "Semantic Scholar", "paperswithcode": "Papers with Code"}
    if str(venue).lower() in provider_names:
        venue = f"Retrieved via {provider_names[str(venue).lower()]}"
    title = reference.get("title")
    pieces = [authors, f'"{title}"' if title else "", venue, reference.get("year")]
    text = reference.get("citation") or ", ".join(str(piece) for piece in pieces if piece)
    link = reference.get("doi") or reference.get("url")
    if isinstance(link, str) and link and link not in text:
        text += f". {link}"
    return text if re.match(r"^\[\d+\]", text) else f"[{index}] {text}"


def manuscript_figures(report: Dict):
    """Validate embedded PNG/JPEG figures and yield their data and metadata."""
    from PIL import Image, UnidentifiedImageError

    figures = report.get("figures", [])
    if not isinstance(figures, list) or len(figures) > 4:
        raise ValueError("A manuscript can contain up to four figures.")
    for figure in figures:
        if not isinstance(figure, dict):
            raise ValueError("Invalid figure.")
        data_url = figure.get("data_url")
        caption = figure.get("caption")
        source = figure.get("source", "")
        if not isinstance(caption, str) or not caption.strip() or len(caption) > 300 or not isinstance(source, str) or len(source) > 300:
            raise ValueError("Each figure needs a caption of up to 300 characters.")
        if not isinstance(data_url, str) or len(data_url) > 2_100_000:
            raise ValueError("Each figure must be a PNG or JPEG under 1.5 MB.")
        prefix, separator, encoded = data_url.partition(",")
        if not separator or prefix not in {"data:image/png;base64", "data:image/jpeg;base64"}:
            raise ValueError("Only PNG and JPEG figures are supported.")
        try:
            data = base64.b64decode(encoded, validate=True)
            if len(data) > 1_500_000:
                raise ValueError("Each figure must be under 1.5 MB.")
            with Image.open(io.BytesIO(data)) as image:
                width, height = image.size
                if image.format != ("PNG" if prefix.startswith("data:image/png") else "JPEG") or width * height > 12_000_000:
                    raise ValueError("Figure format or dimensions are unsupported.")
                image.verify()
        except (binascii.Error, UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
            raise ValueError("Could not read the figure image.") from error
        yield data, width, height, caption.strip(), source.strip()


def generate_docx(report: Dict, selected_layout: str | None = None) -> bytes:
    """Generate an editable DOCX using the chosen manuscript layout."""
    doc = Document()
    layout = paper_layout(report, selected_layout)
    two_columns = layout == "ieee"
    margin = 1.9 if two_columns else 2.54
    body_size = 10 if two_columns else 12

    section = doc.sections[0]
    section.page_width = Cm(21)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(1.9)
    section.bottom_margin = Cm(2.54)
    section.left_margin = Cm(margin)
    section.right_margin = Cm(margin)
    if layout == "apa":
        section.page_width = Inches(8.5)
        section.page_height = Inches(11)
        section.top_margin = Inches(1)
        doc.styles["Normal"].paragraph_format.line_spacing = 2

    title_para = doc.add_paragraph()
    title_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title_para.space_before = Pt(0)
    title_para.space_after = Pt(12)
    title_run = title_para.add_run(report.get("title", "Research Paper"))
    title_run.bold = True
    title_run.font.size = Pt(24)
    title_run.font.name = "Times New Roman"

    authors = report.get("authors") or []
    authors_para = doc.add_paragraph()
    authors_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
    authors_para.space_before = Pt(0)
    authors_para.space_after = Pt(12)
    auth_run = authors_para.add_run(", ".join(authors))
    auth_run.italic = True
    auth_run.font.size = Pt(11)
    auth_run.font.name = "Times New Roman"

    affiliations = report.get("affiliations", [])
    if affiliations:
        aff_para = doc.add_paragraph()
        aff_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
        aff_para.space_before = Pt(0)
        aff_para.space_after = Pt(4)
        aff_run = aff_para.add_run("; ".join(affiliations))
        aff_run.font.size = Pt(9)
        aff_run.font.name = "Times New Roman"

    emails = report.get("emails", [])
    if emails:
        em_para = doc.add_paragraph()
        em_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
        em_para.space_before = Pt(0)
        em_para.space_after = Pt(8)
        em_run = em_para.add_run(", ".join(emails))
        em_run.italic = True
        em_run.font.size = Pt(8)
        em_run.font.name = "Times New Roman"

    abs_label = doc.add_paragraph()
    abs_label.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    abs_label.space_before = Pt(0)
    abs_label.space_after = Pt(6)
    label_run = abs_label.add_run("Abstract—")
    label_run.italic = True
    label_run.font.size = Pt(9)
    label_run.font.name = "Times New Roman"
    abs_run = abs_label.add_run(_plain_prose(report.get("abstract") or ""))
    abs_run.font.size = Pt(9)
    abs_run.font.name = "Times New Roman"

    kw_para = doc.add_paragraph()
    kw_para.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    kw_para.space_before = Pt(0)
    kw_para.space_after = Pt(12)
    kw_label = kw_para.add_run("Index Terms—" if two_columns else "Keywords—")
    kw_label.italic = True
    kw_label.font.size = Pt(9)
    kw_label.font.name = "Times New Roman"
    kw_text = kw_para.add_run(", ".join(report.get("keywords", [])))
    kw_text.font.size = Pt(9)
    kw_text.font.name = "Times New Roman"

    if two_columns:
        sect_pr = doc.add_section(WD_SECTION.CONTINUOUS)._sectPr
        cols = sect_pr.find(qn("w:cols"))
        if cols is None:
            cols = parse_xml(f'<w:cols {nsdecls("w")}/>')
            sect_pr.append(cols)
        cols.set(qn("w:num"), "2")
        cols.set(qn("w:space"), "450")

    def add_figures():
        for index, (data, width, height, caption, source) in enumerate(manuscript_figures(report), 1):
            size = min(8.0 if two_columns else 15.0, 9.0 * width / height)
            doc.add_picture(io.BytesIO(data), width=Cm(size))
            picture = doc.paragraphs[-1]
            picture.alignment = WD_ALIGN_PARAGRAPH.CENTER
            picture.paragraph_format.keep_with_next = True
            doc.add_paragraph(f"Figure {index}. {caption}" + (f" Source: {source}" if source else ""))

    sections = report.get("sections", [])
    figure_section = _figure_section(sections)
    if figure_section < 0:
        add_figures()
    for section_index, sec in enumerate(sections):
        heading = sec.get("heading", "")
        content = sec.get("content", "")

        h_para = doc.add_paragraph()
        h_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
        h_para.space_before = Pt(12)
        h_para.space_after = Pt(6)
        h_run = h_para.add_run(heading.upper() if two_columns else heading)
        h_run.bold = True
        h_run.font.size = Pt(body_size)
        h_run.font.name = "Times New Roman"

        for para_text, is_equation in _manuscript_blocks(content):
            equation = _equation_image(para_text) if is_equation else None
            if equation:
                data, width, _ = equation
                doc.add_picture(io.BytesIO(data), width=Cm(min(8.0 if two_columns else 15.0, width * 2.54 / 160)))
                doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
                continue
            if is_equation:
                para_text = _readable_math(para_text)
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.space_before = Pt(0)
            p.space_after = Pt(6)
            run = p.add_run(para_text)
            run.font.size = Pt(body_size)
            run.font.name = "Times New Roman"

        if section_index == figure_section:
            add_figures()

    ack = report.get("acknowledgements", "")
    if ack:
        ack_h = doc.add_paragraph()
        ack_h.alignment = WD_ALIGN_PARAGRAPH.CENTER
        ack_h.space_before = Pt(12)
        ack_h.space_after = Pt(6)
        ack_hr = ack_h.add_run("ACKNOWLEDGEMENTS")
        ack_hr.bold = True
        ack_hr.font.size = Pt(10)
        ack_hr.font.name = "Times New Roman"
        ack_p = doc.add_paragraph()
        ack_p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        ack_p.space_after = Pt(6)
        ack_r = ack_p.add_run(ack)
        ack_r.font.size = Pt(9)
        ack_r.font.name = "Times New Roman"

    refs = report.get("references", [])
    if refs:
        ref_h = doc.add_paragraph()
        ref_h.alignment = WD_ALIGN_PARAGRAPH.CENTER
        ref_h.space_before = Pt(12)
        ref_h.space_after = Pt(6)
        ref_hr = ref_h.add_run("REFERENCES")
        ref_hr.bold = True
        ref_hr.font.size = Pt(10)
        ref_hr.font.name = "Times New Roman"

        for index, ref in enumerate(refs, 1):
            ref_p = doc.add_paragraph()
            ref_p.space_before = Pt(0)
            ref_p.space_after = Pt(3)
            ref_text = _reference_line(ref, index)
            run = ref_p.add_run(ref_text)
            run.font.size = Pt(8)
            run.font.name = "Times New Roman"

    buf = io.BytesIO()
    doc.save(buf)
    buf.seek(0)
    return buf.getvalue()


def _sanitize_pdf(text: str) -> str:
    """Replace Unicode chars that fpdf2 can't render."""
    if not text:
        return ""
    replacements = {
        "\u2014": " -- ", "\u2013": " - ", "\u2018": "'", "\u2019": "'",
        "\u201c": '"', "\u201d": '"', "\u2026": "...", "\u2022": "*",
        "\u00a0": " ", "\u2192": "->", "\u2190": "<-", "\u2264": "<=",
        "\u2265": ">=", "\u00d7": "x", "\u00f7": "/", "\u2208": " in ",
    }
    for old, new in replacements.items():
        text = text.replace(old, new)
    return text


def _latin1_safe(text: str) -> str:
    """Replace common Unicode punctuation with Latin-1 equivalents for built-in PDF fonts."""
    if not text:
        return ""
    replacements = {
        "\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2013": "-", "\u2014": "--", "\u2015": "--",
        "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"',
        "\u2022": "*", "\u2026": "...", "\u00a0": " ", "\u202f": " ",
    }
    for k, v in replacements.items():
        text = text.replace(k, v)
    return text.encode("latin-1", "replace").decode("latin-1")


def generate_pdf(report: Dict, selected_layout: str | None = None) -> bytes:
    """Render a manuscript using the selected PDF layout."""
    from fpdf import FPDF
    from fpdf.enums import MethodReturnValue
    import os

    # ── IEEE layout constants (A4 in mm) ──
    layout = paper_layout(report, selected_layout)
    column_count = 2 if layout == "ieee" else 1
    PAGE_W, PAGE_H = (215.9, 279.4) if layout == "apa" else (210, 297)
    MARGIN_L = MARGIN_R = MARGIN_TOP = MARGIN_BOT = 15 if column_count == 2 else 25.4
    COL_GAP = 8
    COL_W = (PAGE_W - MARGIN_L - MARGIN_R - (column_count - 1) * COL_GAP) / column_count
    BODY_TOP = MARGIN_TOP  # updated after header

    pdf = FPDF(orientation='P', unit='mm', format=(PAGE_W, PAGE_H))
    pdf.set_auto_page_break(auto=False)
    pdf.set_margins(MARGIN_L, MARGIN_TOP, MARGIN_R)

    # Register Times New Roman TTF — cross-platform
    tnr_font_name = "Times"  # fallback: fpdf2 built-in serif font
    font_search_dirs = [
        r"C:\Windows\Fonts",                          # Windows
        os.path.expanduser("~/.fonts"),                # Linux user
        "/usr/share/fonts/truetype/msttcorefonts",     # Linux mscorefonts
        "/usr/share/fonts/TTF",                        # Linux generic
        "/System/Library/Fonts",                        # macOS
    ]
    tnr_files = {
        "":   "times.ttf",
        "B":  "timesbd.ttf",
        "I":  "timesi.ttf",
        "BI": "timesbi.ttf",
    }
    for font_dir in font_search_dirs:
        if not os.path.isdir(font_dir):
            continue
        found = sum(1 for f in tnr_files.values() if os.path.exists(os.path.join(font_dir, f)))
        if found >= 2:
            tnr_font_name = "TNR"
            for style, fname in tnr_files.items():
                pdf.add_font("TNR", style, os.path.join(font_dir, fname))
            break

    def safe_text(text: str):
        clean = _sanitize_pdf(text)
        if tnr_font_name == "TNR":
            return clean
        replacements = {"κ": "kappa", "α": "alpha", "β": "beta", "λ": "lambda", "σ": "sigma", "ρ": "rho"}
        for symbol, spelling in replacements.items():
            clean = clean.replace(symbol, spelling)
        return _latin1_safe(clean)

    def _col_x(col: int) -> float:
        return MARGIN_L + col * (COL_W + COL_GAP)

    def _bottom() -> float:
        return PAGE_H - MARGIN_BOT

    def _write_header():
        """Single-column header: title, authors+affiliations, abstract, keywords."""
        pdf.add_page()

        # Title
        pdf.set_font(tnr_font_name, "B", 24)
        pdf.set_x(MARGIN_L)
        pdf.multi_cell(PAGE_W - MARGIN_L - MARGIN_R, 10, safe_text(
            report.get("title", "Research Paper")), align="C")
        pdf.ln(6)

        # Authors with affiliation markers
        authors = report.get("authors") or []
        affiliations = report.get("affiliations", [])
        emails = report.get("emails", [])

        # Author names (centered, italic)
        sup_digits = ["\u00b9", "\u00b2", "\u00b3", "\u2074", "\u2075", "\u2076", "\u2077", "\u2078", "\u2079"]
        author_line = ""
        for i, name in enumerate(authors):
            if i > 0:
                author_line += ",  "
            sup = sup_digits[i] if i < len(sup_digits) and len(authors) > 1 else ""
            author_line += safe_text(f"{name}{sup}")
        pdf.set_font(tnr_font_name, "I", 11)
        pdf.set_x(MARGIN_L)
        if author_line:
            pdf.multi_cell(PAGE_W - MARGIN_L - MARGIN_R, 6, author_line, align="C")
            pdf.ln(2)

        # Affiliations
        if affiliations:
            sup_digits = ["\u00b9", "\u00b2", "\u00b3", "\u2074", "\u2075", "\u2076", "\u2077", "\u2078", "\u2079"]
            for i, aff in enumerate(affiliations):
                marker = sup_digits[i] if i < len(sup_digits) and len(affiliations) > 1 else ""
                pdf.set_font(tnr_font_name, "", 9)
                pdf.set_x(MARGIN_L)
                pdf.multi_cell(PAGE_W - MARGIN_L - MARGIN_R, 4.5,
                               safe_text(f"{marker}{aff}"), align="C")
            pdf.ln(1)

        # Emails
        if emails:
            email_str = ", ".join(safe_text(e) for e in emails)
            pdf.set_font(tnr_font_name, "I", 8)
            pdf.set_x(MARGIN_L)
            pdf.multi_cell(PAGE_W - MARGIN_L - MARGIN_R, 4, f"Corresponding author: {email_str}",
                           align="C", new_x="LMARGIN", new_y="NEXT")
            pdf.ln(3)

        # Abstract
        pdf.set_font(tnr_font_name, "B", 9)
        pdf.set_x(MARGIN_L)
        if report.get("abstract"):
            pdf.cell(0, 5, "Abstract", new_x="LMARGIN", new_y="NEXT")
            pdf.set_font(tnr_font_name, "", 9 if column_count == 2 else 11)
            pdf.multi_cell(0, 4.5, safe_text(_plain_prose(report["abstract"])), align="L", new_x="LMARGIN")
            pdf.ln(2)

        # Index Terms
        keywords = report.get("keywords", [])
        if keywords:
            pdf.set_font(tnr_font_name, "B", 9)
            pdf.set_x(MARGIN_L)
            keyword_label = "Index terms" if column_count == 2 else "Keywords"
            pdf.multi_cell(0, 5, safe_text(f"{keyword_label}: {', '.join(keywords)}"), align="L", new_x="LMARGIN")
            pdf.ln(2)

        # Horizontal rule
        y_rule = pdf.get_y() + 1
        pdf.line(MARGIN_L, y_rule, PAGE_W - MARGIN_R, y_rule)
        pdf.set_y(y_rule + 3)

    def _add_page_with_cols():
        pdf.add_page()
        pdf.set_y(MARGIN_TOP)
        pdf.set_x(_col_x(0))

    # ── Track column positions ──
    col_y = [0.0, 0.0]
    active_col = 0

    def _switch_col():
        nonlocal active_col
        if active_col + 1 < column_count:
            active_col = 1
            pdf.set_y(col_y[1])
            pdf.set_x(_col_x(1))
        else:
            _add_page_with_cols()
            active_col = 0
            col_y[0] = MARGIN_TOP
            col_y[1] = MARGIN_TOP
            pdf.set_y(MARGIN_TOP)
            pdf.set_x(_col_x(0))

    def _check_space(needed_mm: float) -> bool:
        if pdf.get_y() + needed_mm > _bottom():
            _switch_col()
            return False
        return True

    def _word_wrap(text: str, font_style: str, font_size: float) -> list:
        """Manually word-wrap text into lines that fit within COL_W."""
        pdf.set_font(tnr_font_name, font_style, font_size)
        pdf.set_x(_col_x(active_col))
        return pdf.multi_cell(COL_W, 4.5, safe_text(text), dry_run=True, output=MethodReturnValue.LINES)

    def _col_write_line(line: str, font_style: str, font_size: float,
                        align: str = "L", line_h: float = 4.5):
        """Write a single line in the current column."""
        if pdf.get_y() + line_h > _bottom():
            _switch_col()
        pdf.set_font(tnr_font_name, font_style, font_size)
        pdf.set_x(_col_x(active_col))
        safe = "L" if align == "J" else align
        pdf.cell(COL_W, line_h, line, align=safe, new_x="LMARGIN", new_y="NEXT")
        pdf.set_x(_col_x(active_col))

    def _col_multi_cell(text: str, font_style: str = "", font_size: float = 10,
                        align: str = "J", line_h: float = 4.5):
        """Write paragraph text within current column, splitting across columns/pages as needed."""
        lines = _word_wrap(text, font_style, font_size)
        for line in lines:
            _col_write_line(line, font_style, font_size, "L", line_h)
        col_y[active_col] = pdf.get_y()

    def _col_heading(numeral: str, title: str):
        """Write an IEEE section heading within the column."""
        full = f"{numeral}. {_sanitize_pdf(title.upper())}" if column_count == 2 else _sanitize_pdf(title)
        _check_space(12)
        _col_multi_cell(full, "B", 10 if column_count == 2 else 12, "L", 6)
        pdf.ln(1)
        col_y[active_col] = pdf.get_y()

    # ── Generate PDF ──
    _write_header()

    BODY_TOP = pdf.get_y()
    col_y = [BODY_TOP, BODY_TOP]
    active_col = 0
    pdf.set_x(_col_x(0))

    sections = report.get("sections", [])
    numerals = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X",
                "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"]

    def add_figures():
        for index, (data, width, height, caption, source) in enumerate(manuscript_figures(report), 1):
            image_width = min(COL_W - 2, 70 * width / height)
            image_height = image_width * height / width
            caption_text = f"Figure {index}. {caption}" + (f" Source: {source}" if source else "")
            caption_lines = _word_wrap(caption_text, "", 9)
            _check_space(image_height + 5 + len(caption_lines) * 4)
            y = pdf.get_y()
            pdf.image(io.BytesIO(data), x=_col_x(active_col) + (COL_W - image_width) / 2, y=y, w=image_width, h=image_height)
            pdf.set_y(y + image_height + 2)
            _col_multi_cell(caption_text, font_size=9, line_h=4)
            pdf.ln(3)

    figure_section = _figure_section(sections)
    if figure_section < 0:
        add_figures()
    for i, sec in enumerate(sections):
        heading = sec.get("heading", "")
        content = sec.get("content", "")

        numeral = numerals[i] if i < len(numerals) else str(i + 1)

        if heading.strip():
            # Strip existing numeral prefix like "I. " or "1. " if present
            clean_heading = re.sub(r'^[IVXLC]+[\.\s]+', '', heading.strip())
            clean_heading = re.sub(r'^\d+[\.\s]+', '', clean_heading)
            if clean_heading.strip():
                _col_heading(numeral, clean_heading)
            else:
                _col_heading(numeral, heading)

        for para_text, is_equation in _manuscript_blocks(content):
            equation = _equation_image(para_text) if is_equation else None
            if equation:
                data, width, height = equation
                w = min(COL_W - 2, width * 25.4 / 160)
                h = w * height / width
                _check_space(h + 4)
                y = pdf.get_y()
                pdf.image(io.BytesIO(data), x=_col_x(active_col) + (COL_W - w) / 2, y=y, w=w, h=h)
                pdf.set_y(y + h + 4)
                continue
            if is_equation:
                para_text = _readable_math(para_text)
            _col_multi_cell(para_text, font_size=10 if column_count == 2 else 12,
                            line_h=8 if layout == "apa" else 4.8)
            pdf.ln(2.5)
            col_y[active_col] = pdf.get_y()

        if i == figure_section:
            add_figures()

    # ── Acknowledgements ──
    ack = report.get("acknowledgements", "")
    if ack:
        _check_space(20)
        _col_write_line("ACKNOWLEDGMENT", "B", 10, "L", 6)
        pdf.ln(1)
        _col_multi_cell(ack)
        pdf.ln(2)
        col_y[active_col] = pdf.get_y()

    # ── References ──
    refs = report.get("references", [])
    if refs:
        _check_space(20)
        _col_write_line("REFERENCES", "B", 10, "L", 6)
        pdf.ln(1)
        col_y[active_col] = pdf.get_y()

        for index, ref in enumerate(refs, 1):
            ref_text = _reference_line(ref, index)
            _col_multi_cell(ref_text, font_size=8, line_h=3.8)
            pdf.ln(0.8)
            col_y[active_col] = pdf.get_y()

    # ── Page numbers (bottom center, all pages) ──
    for pg in range(1, pdf.pages_count + 1):
        pdf.page = pg
        pdf.set_y(-10)
        pdf.set_font(tnr_font_name, "", 9)
        pdf.cell(0, 5, str(pg), align="C")

    buf = io.BytesIO()
    pdf.output(buf)
    buf.seek(0)
    return buf.getvalue()


def generate_pptx(presentation: dict) -> bytes:
    """Generate PPTX from presentation slide data."""
    from pptx import Presentation
    from pptx.util import Inches, Pt as PptxPt
    from pptx.dml.color import RGBColor

    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)

    slides_data = presentation.get("slides", [])

    for i, slide_data in enumerate(slides_data):
        layout = prs.slide_layouts[6] if i == 0 else prs.slide_layouts[1]
        slide = prs.slides.add_slide(layout)

        bg = slide.background
        fill = bg.fill
        fill.solid()
        fill.fore_color.rgb = RGBColor(0x0A, 0x0A, 0x0F)

        title = slide_data.get("title", "")
        subtitle = slide_data.get("subtitle", "")
        bullets = slide_data.get("bullets", [])

        txBox = slide.shapes.add_textbox(Inches(0.8), Inches(0.5), Inches(11.7), Inches(1.0))
        tf = txBox.text_frame
        tf.word_wrap = True
        p = tf.paragraphs[0]
        p.text = title
        p.font.size = PptxPt(36)
        p.font.bold = True
        p.font.color.rgb = RGBColor(0xE8, 0xE8, 0xF0)

        if subtitle:
            txBox2 = slide.shapes.add_textbox(Inches(0.8), Inches(1.4), Inches(11.7), Inches(0.6))
            tf2 = txBox2.text_frame
            p2 = tf2.paragraphs[0]
            p2.text = subtitle
            p2.font.size = PptxPt(18)
            p2.font.color.rgb = RGBColor(0x88, 0x88, 0xA8)

        if bullets:
            txBox3 = slide.shapes.add_textbox(Inches(0.8), Inches(2.2), Inches(11.7), Inches(4.5))
            tf3 = txBox3.text_frame
            tf3.word_wrap = True
            for j, bullet in enumerate(bullets):
                p3 = tf3.paragraphs[0] if j == 0 else tf3.add_paragraph()
                p3.text = f"\u2022  {bullet}"
                p3.font.size = PptxPt(16)
                p3.font.color.rgb = RGBColor(0x88, 0x88, 0xA8)
                p3.space_after = PptxPt(8)

        notes_text = slide_data.get("notes", "")
        if notes_text:
            slide.notes_slide.notes_text_frame.text = notes_text

    buf = io.BytesIO()
    prs.save(buf)
    buf.seek(0)
    return buf.getvalue()


def _esc(text: str) -> str:
    """Escape HTML entities."""
    return (text.replace("&", "&amp;").replace("<", "&lt;")
            .replace(">", "&gt;").replace('"', "&quot;"))
