"""Build the SQLite database for the UCI Online Retail case study.

Usage: python3 build_database.py "Online Retail.xlsx"
Python standard library only. Existing output files are preserved.
Source: https://doi.org/10.24432/C5BW33 (CC BY 4.0).
"""
import argparse
import hashlib
import json
import sqlite3
import tempfile
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta
from pathlib import Path
from zipfile import ZipFile

NAMESPACE = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
HEADERS = ("InvoiceNo", "StockCode", "Description", "Quantity",
           "InvoiceDate", "UnitPrice", "CustomerID", "Country")
EPOCH = datetime(1899, 12, 30)


def records(source):
    with ZipFile(source) as workbook:
        assert workbook.testzip() is None
        book = ET.fromstring(workbook.read("xl/workbook.xml"))
        properties = book.find(f"{NAMESPACE}workbookPr")
        assert properties is None or properties.get("date1904") in (None, "0", "false")
        shared_strings = ET.fromstring(workbook.read("xl/sharedStrings.xml"))
        strings = [
            "".join(node.text or "" for node in item.iter(f"{NAMESPACE}t"))
            for item in shared_strings
        ]
        with workbook.open("xl/worksheets/sheet1.xml") as worksheet:
            sheet_data = None
            expected_row = 1
            for event, element in ET.iterparse(worksheet, events=("start", "end")):
                if event == "start" and element.tag == f"{NAMESPACE}sheetData":
                    sheet_data = element
                if event != "end" or element.tag != f"{NAMESPACE}row":
                    continue
                assert int(element.attrib["r"]) == expected_row
                values = [None] * len(HEADERS)
                for cell in element:
                    col = ord(cell.attrib["r"][0]) - ord("A")
                    assert cell.attrib["r"] == f"{chr(ord('A') + col)}{expected_row}"
                    assert 0 <= col < len(HEADERS)
                    value = cell.findtext(f"{NAMESPACE}v")
                    kind = cell.get("t", "n")
                    assert kind in ("s", "n"), (kind, expected_row)
                    if value is not None:
                        values[col] = strings[int(value)] if kind == "s" else value
                if expected_row == 1:
                    assert tuple(values) == HEADERS, values
                else:
                    for col in (3,):
                        if values[col] is not None:
                            values[col] = int(values[col])
                    if values[4] is not None:
                        seconds = float(values[4]) * 86400
                        assert abs(seconds - round(seconds)) < 0.0001
                        date = EPOCH + timedelta(seconds=round(seconds))
                        values[4] = date.isoformat(sep=" ", timespec="seconds")
                    if values[5] is not None:
                        values[5] = float(values[5])
                    yield tuple(values)
                expected_row += 1
                sheet_data.remove(element)
            assert expected_row == 541911, expected_row


def hash_row(digest, row):
    digest.update(json.dumps(row, ensure_ascii=False, separators=(",", ":")).encode())
    digest.update(b"\n")


def main():
    arguments = argparse.ArgumentParser(description=__doc__)
    arguments.add_argument("workbook", type=Path)
    arguments.add_argument("--output", type=Path, default=Path("uci_online_retail.sqlite"))
    args = arguments.parse_args()
    if not __debug__:
        arguments.error("Run without the -O flag so workbook checks are enabled.")
    if not args.workbook.is_file():
        arguments.error("The extracted Online Retail.xlsx workbook is required.")
    if args.output.exists():
        arguments.error("The output already exists. Choose another path with --output.")
    if not args.output.parent.is_dir():
        arguments.error("The output directory must already exist.")

    with tempfile.TemporaryDirectory(prefix="retail-import-", dir=args.output.parent) as folder:
        temporary = Path(folder) / "build.sqlite"
        source_hash = hashlib.sha256()
        with sqlite3.connect(temporary) as database:
            database.execute("""
                CREATE TABLE online_retail (
                    InvoiceNo TEXT, StockCode TEXT, Description TEXT,
                    Quantity INTEGER, InvoiceDate TEXT, UnitPrice REAL,
                    CustomerID TEXT, Country TEXT
                )
            """)

            def rows_to_insert():
                for row in records(args.workbook):
                    hash_row(source_hash, row)
                    yield row

            database.executemany(
                "INSERT INTO online_retail VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                rows_to_insert(),
            )
            database.commit()
            if database.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise RuntimeError("SQLite integrity check failed.")
            count = database.execute("SELECT COUNT(*) FROM online_retail").fetchone()[0]
            if count != 541909:
                raise ValueError(f"Expected 541909 source lines, received {count}.")
            stored_hash = hashlib.sha256()
            for row in database.execute("SELECT * FROM online_retail ORDER BY rowid"):
                hash_row(stored_hash, row)
            if stored_hash.digest() != source_hash.digest():
                raise RuntimeError("Stored values differ from parsed source values.")
        # Exclusive creation prevents overwriting an output created during import.
        with args.output.open("xb") as destination:
            try:
                with temporary.open("rb") as imported:
                    import shutil
                    shutil.copyfileobj(imported, destination)
            except BaseException:
                args.output.unlink(missing_ok=True)
                raise
    print(f"Verified {count:,} invoice lines in {args.output}")


if __name__ == "__main__":
    main()
