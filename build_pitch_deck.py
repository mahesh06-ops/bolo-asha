from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.pagesizes import landscape
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas
from reportlab.lib.utils import simpleSplit

OUTPUT = Path(__file__).parent / "output" / "pdf" / "pitch-deck.pdf"
OUTPUT.parent.mkdir(parents=True, exist_ok=True)
WIDTH, HEIGHT = 960, 540
INK = colors.HexColor("#263B34")
GREEN = colors.HexColor("#176B5B")
PALE = colors.HexColor("#EAF3ED")
MINT = colors.HexColor("#C7E2D2")
MUTED = colors.HexColor("#78877F")
PAPER = colors.HexColor("#F5F7F3")
WHITE = colors.white


def text(c, x, y, value, size=16, color=INK, font="Helvetica"):
    c.setFillColor(color)
    c.setFont(font, size)
    c.drawString(x, y, value)


def paragraph(c, x, y, value, width, size=14, leading=20, color=INK):
    c.setFillColor(color)
    c.setFont("Helvetica", size)
    lines = simpleSplit(value, "Helvetica", size, width)
    for line in lines:
        c.drawString(x, y, line)
        y -= leading
    return y


def base(c, number, section, source=""):
    c.setFillColor(PAPER)
    c.rect(0, 0, WIDTH, HEIGHT, fill=1, stroke=0)
    c.setFillColor(GREEN)
    c.rect(0, HEIGHT - 9, WIDTH, 9, fill=1, stroke=0)
    text(c, 42, 31, "BOLO ASHA  /  PROTOTYPE", 8, MUTED, "Helvetica-Bold")
    text(c, WIDTH - 95, 31, f"{number:02d}  /  05", 8, MUTED, "Helvetica-Bold")
    if source:
        c.setFont("Helvetica", 7)
        c.setFillColor(MUTED)
        c.drawString(42, 16, source)
    text(c, 42, HEIGHT - 54, section.upper(), 9, GREEN, "Helvetica-Bold")


def title(c, value, subtitle=None):
    text(c, 42, HEIGHT - 94, value, 27, INK, "Helvetica-Bold")
    if subtitle:
        text(c, 43, HEIGHT - 119, subtitle, 11, MUTED)


def bullet(c, x, y, head, body, width=390):
    c.setFillColor(GREEN)
    c.circle(x + 4, y + 5, 4, fill=1, stroke=0)
    text(c, x + 18, y, head, 14, INK, "Helvetica-Bold")
    return paragraph(c, x + 18, y - 22, body, width - 18, 11, 16, MUTED) - 20


def pill(c, x, y, w, label, fill=PALE, color=GREEN):
    c.setFillColor(fill)
    c.roundRect(x, y, w, 25, 12, fill=1, stroke=0)
    text(c, x + 11, y + 8, label, 9, color, "Helvetica-Bold")


def slide_cover(c):
    c.setFillColor(GREEN)
    c.rect(0, 0, WIDTH, HEIGHT, fill=1, stroke=0)
    c.setFillColor(colors.HexColor("#125648"))
    c.circle(790, 280, 245, fill=1, stroke=0)
    c.setFillColor(colors.HexColor("#1F7662"))
    c.circle(790, 280, 172, fill=1, stroke=0)
    text(c, 54, HEIGHT - 78, "BOLO ASHA", 13, MINT, "Helvetica-Bold")
    text(c, 54, HEIGHT - 190, "Listen first.", 43, WHITE, "Helvetica-Bold")
    text(c, 54, HEIGHT - 245, "Record simply.", 43, MINT, "Helvetica-Bold")
    paragraph(c, 56, HEIGHT - 290, "A multilingual antenatal visit note for community health workers.", 490, 17, 24, WHITE)
    pill(c, 56, 91, 139, "VOICE + LOCAL NOTES", colors.HexColor("#2A7967"), WHITE)
    text(c, 56, 55, "Hackathon prototype  |  1 December 2026", 10, MINT)
    # A simple conversation-to-register illustration built from editable vector shapes.
    c.setFillColor(WHITE)
    c.roundRect(663, 160, 224, 194, 16, fill=1, stroke=0)
    c.setFillColor(PALE)
    c.roundRect(684, 292, 140, 34, 12, fill=1, stroke=0)
    c.setFillColor(MINT)
    c.circle(701, 309, 6, fill=1, stroke=0)
    c.setFillColor(GREEN)
    c.roundRect(684, 240, 173, 34, 12, fill=1, stroke=0)
    c.setFillColor(WHITE)
    c.roundRect(684, 188, 130, 34, 12, fill=1, stroke=0)
    text(c, 697, 302, "Mother's language", 10, INK)
    text(c, 698, 251, "English visit note", 10, WHITE, "Helvetica-Bold")
    text(c, 698, 199, "Local + Excel", 10, INK)
    c.showPage()


def slide_problem(c):
    base(c, 2, "Problem and solution")
    title(c, "A home visit should not become a paperwork task.", "Bolo Asha prototypes a short path from conversation to a reviewable record.")
    bullet(c, 54, 340, "The moment", "An ASHA worker speaks with a pregnant woman in her preferred language during a home visit.")
    bullet(c, 54, 245, "The friction to test", "Remembering dates and details while moving between conversation, registers and follow-up can be difficult.")
    bullet(c, 54, 150, "The prototype", "Capture the original words, prepare concise English antenatal notes, confirm the visit and export a workbook.")
    c.setFillColor(WHITE)
    c.roundRect(560, 132, 345, 242, 15, fill=1, stroke=0)
    text(c, 588, 338, "ONE VISIT · THREE STEPS", 9, GREEN, "Helvetica-Bold")
    steps = [("01", "Choose language", "Name and age can stay blank"), ("02", "Talk and review", "Original + English notes"), ("03", "Save and export", "Patient, visits, follow-ups")]
    y = 285
    for num, head, desc in steps:
        c.setFillColor(PALE); c.circle(608, y + 4, 15, fill=1, stroke=0)
        text(c, 598, y + 1, num, 8, GREEN, "Helvetica-Bold")
        text(c, 636, y + 8, head, 13, INK, "Helvetica-Bold")
        text(c, 636, y - 10, desc, 10, MUTED)
        y -= 68
    c.showPage()


def slide_users(c):
    source = "Source: National Health Mission MIS, June 2026, indicator 23.1; nhm.gov.in/MIS-NHM/2026-27/june-2026/ES.pdf."
    base(c, 3, "Who it is for", source)
    title(c, "Start with ASHA workers recording antenatal home visits.", "Pilot with one local team before expanding across languages and districts.")
    c.setFillColor(GREEN)
    c.roundRect(50, 167, 310, 198, 16, fill=1, stroke=0)
    text(c, 76, 314, "944,851", 39, WHITE, "Helvetica-Bold")
    text(c, 77, 279, "rural ASHAs in position", 16, WHITE, "Helvetica-Bold")
    paragraph(c, 77, 249, "India-wide potential user base for a tool designed around ASHA workflows; this figure excludes urban ASHAs.", 247, 11, 16, MINT)
    text(c, 77, 187, "As of June 2026 · Government of India MIS", 8, MINT)
    bullet(c, 413, 326, "Primary user", "ASHA workers who visit pregnant women and need concise, dated notes.", 460)
    bullet(c, 413, 235, "Care partners", "ANMs and supervisors who review visit details and agreed follow-up.", 460)
    bullet(c, 413, 144, "First rollout", "A small district or block pilot, with local language and register review before wider use.", 460)
    c.showPage()


def slide_dependencies(c):
    base(c, 4, "What it depends on")
    title(c, "The core workflow opens without an AI key.", "Translation is optional, explicit, and kept behind patient consent.")
    bullet(c, 54, 344, "Microphone", "Browser speech recognition where supported; typed transcript is the fallback.", 420)
    bullet(c, 54, 246, "Translation + extraction", "Optional OpenAI API call, configured through an environment variable. Never required to start.", 420)
    bullet(c, 54, 148, "Storage + export", "Node.js and local SQLite for records; the prototype generates an Excel workbook locally.", 420)
    c.setFillColor(WHITE)
    c.roundRect(532, 136, 372, 250, 15, fill=1, stroke=0)
    text(c, 557, 350, "IF A SERVICE IS UNAVAILABLE", 9, GREEN, "Helvetica-Bold")
    paragraph(c, 557, 317, "Keep the original transcript. Fill or correct the short form manually. Save locally and export the same register.", 315, 14, 21, INK)
    c.setStrokeColor(colors.HexColor("#E8EDE6")); c.line(557, 232, 880, 232)
    text(c, 557, 207, "DATA + SAFETY", 9, GREEN, "Helvetica-Bold")
    paragraph(c, 557, 183, "Only send text after consent. Review extracted fields. This prototype is not encrypted, authenticated, or a diagnostic tool; demo with fictional data.", 315, 11, 16, MUTED)
    c.showPage()


def slide_launch(c):
    base(c, 5, "Launch plan")
    title(c, "Earn trust in one small pilot before scaling.", "The next step is workflow validation with ASHAs and ANMs, not a broad launch.")
    columns = [
        ("01  CO-DESIGN", "Work with ASHA workers and ANMs to trim fields and align the export with current local registers."),
        ("02  PILOT", "Test with fictional or approved consented data in one block; include Kannada and another local language."),
        ("03  LEARN", "Measure transcription corrections, time to complete a visit, missing fields and follow-up usefulness."),
    ]
    x_positions = [52, 354, 656]
    for x, (heading, body) in zip(x_positions, columns):
        c.setFillColor(WHITE); c.roundRect(x, 154, 250, 220, 14, fill=1, stroke=0)
        text(c, x + 20, 337, heading, 10, GREEN, "Helvetica-Bold")
        paragraph(c, x + 20, 300, body, 210, 14, 21, INK)
    text(c, 54, 98, "Expansion gate", 10, GREEN, "Helvetica-Bold")
    paragraph(c, 54, 76, "Expand only when frontline users confirm the note is accurate, quick to correct, and compatible with the approved data process.", 820, 12, 17, MUTED)
    c.showPage()


def build():
    doc = canvas.Canvas(str(OUTPUT), pagesize=(WIDTH, HEIGHT), pageCompression=1)
    doc.setTitle("Bolo Asha - Hackathon Pitch")
    doc.setAuthor("Bolo Asha prototype team")
    slide_cover(doc)
    slide_problem(doc)
    slide_users(doc)
    slide_dependencies(doc)
    slide_launch(doc)
    doc.save()
    print(OUTPUT)


if __name__ == "__main__":
    build()

