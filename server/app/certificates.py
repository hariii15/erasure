"""PDF reports for model predictions and simulated sanitization outcomes.

These reports never attest that physical storage has been erased.
"""
from datetime import datetime, timezone
from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle


def render_report(title: str, sections: list[tuple[str, list[tuple[str, object]]]]) -> bytes:
    output = BytesIO()
    styles = getSampleStyleSheet()
    document = SimpleDocTemplate(output, pagesize=A4, leftMargin=44, rightMargin=44,
                                 topMargin=40, bottomMargin=45, title=title, author="SecureCycle AI")
    body = [Paragraph("SECURECYCLE AI", styles["Heading2"]), Paragraph(title, styles["Title"]),
            Paragraph("Generated " + datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"), styles["Normal"]),
            Spacer(1, 14), Paragraph("Model prediction / simulation report. No physical erasure or verification was performed. "
                                    "This document is not proof of sanitization.", styles["Normal"]), Spacer(1, 16)]
    for heading, fields in sections:
        body.append(Paragraph(escape(heading), styles["Heading2"]))
        rows = [[Paragraph(escape(str(label).replace("_", " ").title()), styles["Normal"]),
                 Paragraph(escape(str(value)), styles["Normal"])] for label, value in fields]
        table = Table(rows, colWidths=[175, 332], hAlign="LEFT")
        table.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#edf2f7")),
            ("LINEBELOW", (0, 0), (-1, -1), .4, colors.HexColor("#d6dde5")),
            ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ]))
        body.extend([table, Spacer(1, 14)])

    def footer(canvas, doc):
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(colors.HexColor("#64748b"))
        canvas.drawString(44, 24, "SecureCycle AI | Prediction and simulation only")
        canvas.drawRightString(A4[0] - 44, 24, f"Page {doc.page}")

    document.build(body, onFirstPage=footer, onLaterPages=footer)
    return output.getvalue()


def device_report(result: dict) -> bytes:
    prediction = result["predictions"]
    return render_report("Device assessment", [
        ("Device profile", list(result["device"].items())),
        ("Model predictions", [("Health score", prediction["health_score"]),
          ("Failure risk", f'{prediction["failure_probability"]:.1%}'),
          ("Recommended method", prediction["recommended_algorithm"]),
          ("Estimated wipe time", f'{prediction["wipe_time_minutes"]} minutes'),
          ("Predicted verification", prediction["predicted_verification"]),
          ("Verification pass probability", f'{prediction["verification_pass_probability"]:.1%}')]),
        ("Lifecycle recommendation", [("Outcome", result["decision"]["lifecycle"]),
          ("Reasons", "; ".join(result["decision"]["reasons"]))]),
    ])


def fleet_report(result: dict) -> bytes:
    summary = result["summary"]
    return render_report("Fleet simulation report", [
        ("Run configuration", [("Run ID", result["run_id"]), *result["config"].items()]),
        ("Simulated outcomes", [("Device count", summary["device_count"]),
          ("Simulated verification passes", summary["verified_count"]),
          ("Simulated verification failures", summary["failed_count"]),
          ("Verified simulated capacity", f'{summary["sanitized_capacity_tb"]} TB'),
          ("Reuse / Refurbish / Recycle / Quarantine", " / ".join(str(summary[k + "_count"]) for k in ["reuse", "refurbish", "recycle", "quarantine"])),
          ("Makespan", f'{summary["makespan_minutes"]} minutes')]),
    ])
