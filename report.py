"""PDF audit report builder. Defensively sanitizes text for Latin-1 fonts."""
from fpdf import FPDF
from models import ProfileInput, AuditResult, AIResult


_CHAR_REPLACEMENTS = {
    "\u2018": "'", "\u2019": "'",      # curly single quotes
    "\u201c": '"', "\u201d": '"',      # curly double quotes
    "\u2013": "-", "\u2014": "--",     # en-dash, em-dash
    "\u2026": "...",                    # ellipsis
    "\u2022": "-",                      # bullet
    "\u00a0": " ",                      # non-breaking space
}


def _sanitize(text: str) -> str:
    """Replace known problem characters, then strip anything still non-Latin-1."""
    for bad, good in _CHAR_REPLACEMENTS.items():
        text = text.replace(bad, good)
    return text.encode("latin-1", "replace").decode("latin-1")


class _AuditPDF(FPDF):
    def header(self) -> None:
        self.set_font("Helvetica", "B", 16)
        self.cell(0, 10, "GBP Audit Report", new_x="LMARGIN", new_y="NEXT")
        self.ln(2)

    def footer(self) -> None:
        self.set_y(-15)
        self.set_font("Helvetica", "I", 8)
        self.cell(0, 10, f"Page {self.page_no()}", align="C")


def _reset_x(pdf: _AuditPDF) -> None:
    """Force cursor back to the left margin before a full-width write."""
    pdf.set_x(pdf.l_margin)


def _section_title(pdf: _AuditPDF, title: str) -> None:
    pdf.ln(4)
    _reset_x(pdf)
    pdf.set_font("Helvetica", "B", 13)
    pdf.multi_cell(pdf.epw, 8, _sanitize(title), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 11)


def _body_text(pdf: _AuditPDF, text: str) -> None:
    _reset_x(pdf)
    pdf.set_font("Helvetica", "", 11)
    pdf.multi_cell(pdf.epw, 6, _sanitize(text), new_x="LMARGIN", new_y="NEXT")


def build_pdf(profile: ProfileInput, audit: AuditResult,
              ai_result: AIResult) -> bytes:
    """Assemble the full audit report and return it as PDF bytes."""
    pdf = _AuditPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    # --- Business + score summary ---
    _reset_x(pdf)
    pdf.set_font("Helvetica", "B", 12)
    pdf.multi_cell(pdf.epw, 7, _sanitize(profile.business_name),
                   new_x="LMARGIN", new_y="NEXT")
    _reset_x(pdf)
    pdf.set_font("Helvetica", "", 11)
    pdf.multi_cell(pdf.epw, 6, _sanitize(f"{profile.primary_category} | {profile.city}"),
                   new_x="LMARGIN", new_y="NEXT")
    pdf.ln(2)
    _reset_x(pdf)
    pdf.set_font("Helvetica", "B", 22)
    pdf.multi_cell(pdf.epw, 12, f"Completeness Score: {audit.score}/100",
                   new_x="LMARGIN", new_y="NEXT")

    # --- Itemized scoring breakdown ---
    _section_title(pdf, "Scoring Breakdown")
    pdf.set_font("Helvetica", "", 11)
    for item in audit.items:
        mark = "[PASS]" if item.passed else "[GAP] "
        line = f"{mark} {item.label}: {item.points_earned}/{item.points_possible} - {item.note}"
        _reset_x(pdf)
        pdf.multi_cell(pdf.epw, 6, _sanitize(line), new_x="LMARGIN", new_y="NEXT")

    # --- AI-generated sections ---
    if ai_result.error:
        _section_title(pdf, "AI Content")
        _body_text(pdf, f"AI content unavailable: {ai_result.error}")
    else:
        ai_sections = [
            ("Optimized Description", ai_result.optimized_description),
            ("Category Suggestions", ai_result.category_suggestions),
            ("Google Posts", ai_result.google_posts),
            ("Q&A Seeding", ai_result.qa_seeding),
            ("Review Replies", ai_result.review_replies),
        ]
        for title, content in ai_sections:
            _section_title(pdf, title)
            _body_text(pdf, content)

    return bytes(pdf.output())