import csv
from decimal import Decimal
from io import BytesIO, StringIO
from xml.sax.saxutils import escape


def render_report(kind, start, end, data):
    rows = [
        ["Yemma — Rapport de gestion"],
        [f"Du {start} au {end} · TND · Suivi des encaissements et décaissements"],
        ["Indicateur", "Montant"],
        *[[label, Decimal(data[key])] for label, key in (
            ("Chiffre d’affaires", "sales"), ("Recettes nettes", "receipts"),
            ("Dépenses payées", "expenses_paid"), ("Résultat de gestion", "result"),
            ("Trésorerie suivie", "balance"), ("À encaisser", "receivable"),
        )],
        ["Catégorie", "Dépenses nettes"],
        *[[item["category"], Decimal(item["expenses"])] for item in data["categories"]],
        ["Date", "Recettes nettes", "Dépenses nettes", "Résultat"],
        *[[item["day"], Decimal(item["receipts"]), Decimal(item["expenses"]),
           Decimal(item["receipts"]) - Decimal(item["expenses"])] for item in data["series"]],
    ]

    def safe(value):
        return "'" + value if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")) else value

    if kind == "csv":
        output = StringIO()
        csv.writer(output, delimiter=";").writerows([safe(value) for value in row] for row in rows)
        return output.getvalue().encode("utf-8-sig"), "text/csv"
    output = BytesIO()
    if kind == "xlsx":
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill

        book = Workbook()
        sheet = book.active
        sheet.title = "Gestion Yemma"
        for row in rows:
            sheet.append([safe(value) for value in row])
        for row in sheet.iter_rows():
            for cell in row:
                if cell.data_type == "n":
                    cell.number_format = "#,##0.000"
        for i in (1, 3, 10, 11 + len(data["categories"])):
            for cell in sheet[i]:
                cell.fill = PatternFill("solid", fgColor="123B2C")
                cell.font = Font(color="FFFFFF", bold=True)
        sheet.column_dimensions["A"].width = 65
        for col in ("B", "C", "D"):
            sheet.column_dimensions[col].width = 22
        sheet.freeze_panes = "B4"
        book.save(output)
        return output.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    from reportlab.lib import colors
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Table, TableStyle

    heading = ParagraphStyle("header", textColor=colors.white, fontSize=9, leading=12)
    body = ParagraphStyle("body", fontSize=9, leading=12)
    table = Table([[Paragraph(escape(str(value)), heading if i < 3 else body) for value in row] + [""] * (4 - len(row))
                   for i, row in enumerate(rows)],
                  colWidths=(250, 76, 76, 76), repeatRows=3)
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 2), colors.HexColor("#123B2C")),
        ("TEXTCOLOR", (0, 0), (-1, 2), colors.white),
        ("SPAN", (0, 0), (-1, 0)), ("SPAN", (0, 1), (-1, 1)),
        ("ROWBACKGROUNDS", (0, 3), (-1, -1), [colors.white, colors.HexColor("#F4F2EC")]),
        ("ALIGN", (1, 3), (-1, -1), "RIGHT"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    SimpleDocTemplate(output, title="Yemma - Rapport de gestion").build([table])
    return output.getvalue(), "application/pdf"
