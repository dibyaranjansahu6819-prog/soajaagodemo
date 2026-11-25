"""Builds the certificate PDF (reportlab only, QR included). Pure function: no database."""
import io

from django.conf import settings
from reportlab.graphics import renderPDF
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfgen import canvas


def verify_url(code):
    base = getattr(settings, "CERTIFICATE_VERIFY_BASE_URL", "http://localhost:5173").rstrip("/")
    return f"{base}/verify/{code}"


def build_pdf(name, badge, issued_on, code):
    """Returns the PDF bytes: member name, badge, date, the code, and a QR to the verify page."""
    buffer = io.BytesIO()
    width, height = landscape(A4)
    pdf = canvas.Canvas(buffer, pagesize=(width, height), pageCompression=0, invariant=1)
    pdf.setTitle("JAAGO certificate")
    pdf.setLineWidth(3)
    pdf.rect(24, 24, width - 48, height - 48)
    pdf.setFont("Helvetica-Bold", 34)
    pdf.drawCentredString(width / 2, height - 110, "Certificate of Achievement")
    pdf.setFont("Helvetica", 16)
    pdf.drawCentredString(width / 2, height - 170, "JAAGO certifies that")
    pdf.setFont("Helvetica-Bold", 30)
    pdf.drawCentredString(width / 2, height - 225, name)
    pdf.setFont("Helvetica", 16)
    pdf.drawCentredString(width / 2, height - 275, "has reached the badge")
    pdf.setFont("Helvetica-Bold", 24)
    pdf.drawCentredString(width / 2, height - 315, badge)
    pdf.setFont("Helvetica", 13)
    pdf.drawCentredString(width / 2, height - 360, f"Issued on {issued_on:%d %B %Y}")

    widget = QrCodeWidget(verify_url(code))
    x0, y0, x1, y1 = widget.getBounds()
    size = 110
    drawing = Drawing(size, size, transform=[size / (x1 - x0), 0, 0, size / (y1 - y0), 0, 0])
    drawing.add(widget)
    renderPDF.draw(drawing, pdf, 60, 50)
    pdf.setFont("Helvetica", 10)
    pdf.drawString(185, 95, "Scan to verify this certificate")
    pdf.drawString(185, 78, f"Certificate code: {code}")
    pdf.showPage()
    pdf.save()
    return buffer.getvalue()
