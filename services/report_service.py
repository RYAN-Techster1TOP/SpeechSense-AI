from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import simpleSplit
import os
import time

REPORT_FOLDER = "reports"
os.makedirs(REPORT_FOLDER, exist_ok=True)


def create_pdf(data):
    file_name = f"speechsense_report_{int(time.time())}.pdf"
    file_path = os.path.join(REPORT_FOLDER, file_name)

    pdf = canvas.Canvas(file_path, pagesize=A4)
    width, height = A4

    pdf.setFillColor(HexColor("#08111f"))
    pdf.rect(0, 0, width, height, fill=1, stroke=0)

    pdf.setFillColor(HexColor("#7dd3fc"))
    pdf.setFont("Helvetica-Bold", 22)
    pdf.drawString(45, height - 55, "SpeechSense AI Report")

    pdf.setFillColor(HexColor("#dcecff"))
    pdf.setFont("Helvetica-Bold", 13)
    pdf.drawString(45, height - 90, f"Workspace: {data.get('source', 'Analysis')}")

    overall = data.get("overall", {})

    pdf.setFont("Helvetica", 11)
    pdf.drawString(
        45,
        height - 120,
        f"Overall Sentiment: {overall.get('label', 'N/A')}"
    )

    pdf.drawString(
        45,
        height - 140,
        f"Confidence: {round(overall.get('score', 0) * 100)}%"
    )

    pdf.drawString(
        45,
        height - 160,
        f"Language: {data.get('language', 'N/A')}"
    )

    pdf.drawString(
        45,
        height - 180,
        f"Word Count: {data.get('word_count', 0)}"
    )

    pdf.setFillColor(HexColor("#7dd3fc"))
    pdf.setFont("Helvetica-Bold", 14)
    pdf.drawString(45, height - 220, "Transcript / Submitted Text")

    pdf.setFillColor(HexColor("#dcecff"))
    pdf.setFont("Helvetica", 10)

    transcript = data.get("transcript", "No text available.")
    lines = simpleSplit(transcript, "Helvetica", 10, width - 90)

    y_position = height - 245

    for line in lines:
        if y_position < 70:
            pdf.showPage()
            pdf.setFillColor(HexColor("#08111f"))
            pdf.rect(0, 0, width, height, fill=1, stroke=0)
            pdf.setFillColor(HexColor("#dcecff"))
            pdf.setFont("Helvetica", 10)
            y_position = height - 55

        pdf.drawString(45, y_position, line)
        y_position -= 15

    pdf.save()

    return file_path