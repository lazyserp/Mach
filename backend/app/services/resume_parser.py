import io
import re
import zipfile
from pathlib import Path

from docx import Document
from pypdf import PdfReader

MAX_FILE_BYTES = 5 * 1024 * 1024  # 5 MB compressed upload limit
MAX_DOCX_UNCOMPRESSED_BYTES = 20 * 1024 * 1024  # 20 MB max expanded XML inside DOCX
MAX_DOCX_ENTRIES = 200
MAX_PDF_PAGES = 20
MAX_EXTRACTED_CHARS = 20_000
ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt"}


def _extract_pdf(content: bytes) -> str:
    # io.BytesIO lets PdfReader read raw bytes from memory (no temp file needed on disk)
    reader = PdfReader(io.BytesIO(content))
    pages = [(page.extract_text() or "").strip() for page in reader.pages[:MAX_PDF_PAGES]]
    return "\n\n".join(p for p in pages if p)


def _validate_docx_archive(content: bytes) -> None:
    try:
        with zipfile.ZipFile(io.BytesIO(content)) as zf:
            infos = zf.infolist()
            if len(infos) > MAX_DOCX_ENTRIES:
                raise ValueError("DOCX archive contains too many entries.")
            total_uncompressed = sum(max(0, info.file_size) for info in infos)
            if total_uncompressed > MAX_DOCX_UNCOMPRESSED_BYTES:
                raise ValueError("DOCX file exceeds maximum safe uncompressed size.")
    except zipfile.BadZipFile as exc:
        raise ValueError("Invalid or corrupted DOCX file.") from exc


def _extract_docx(content: bytes) -> str:
    _validate_docx_archive(content)
    doc = Document(io.BytesIO(content))
    parts: list[str] = []

    # 1. Standard body paragraphs
    for para in doc.paragraphs:
        text = para.text.strip()
        if text:
            parts.append(text)

    # 2. Many resumes use tables for 2-column layouts, so pull cell text too
    for table in doc.tables:
        for row in table.rows:
            row_cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if row_cells:
                parts.append(" | ".join(row_cells))

    return "\n".join(parts)


def extract_resume_text(filename: str, content: bytes) -> str:
    if not content:
        raise ValueError("Uploaded file is empty.")

    if len(content) > MAX_FILE_BYTES:
        raise ValueError("File is too large. Please upload a file under 5 MB.")

    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError("Unsupported file type. Please upload a PDF, DOCX, or TXT resume.")

    try:
        if ext == ".pdf":
            raw_text = _extract_pdf(content)
        elif ext == ".docx":
            raw_text = _extract_docx(content)
        else:
            raw_text = content.decode("utf-8", errors="ignore")
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(
            "Could not read this file. Please make sure it is not corrupted or password-protected."
        ) from exc

    # Normalize Windows line endings and collapse huge blank gaps
    cleaned = raw_text.replace("\r\n", "\n").replace("\r", "\n")
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned).strip()
    if len(cleaned) > MAX_EXTRACTED_CHARS:
        cleaned = cleaned[:MAX_EXTRACTED_CHARS]

    if len(cleaned) < 20:
        raise ValueError(
            "Could not extract enough text from this resume (it may be a scanned image PDF)."
        )

    return cleaned
