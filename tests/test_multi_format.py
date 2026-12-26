import unittest
import os
import shutil
import tempfile
from pathlib import Path

import fitz  # PyMuPDF
import docx
from pptx import Presentation

from services.document_parser import extract_text, SUPPORTED_EXTENSIONS
from app.ingest import ingest_document
from app.retrieve import retrieve_chunks
from app.embed import delete_document, reset_collection
from app.database import initialize_database, delete_document_metadata, get_documents


class TestMultiFormatProcessing(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        initialize_database()
        cls.temp_dir = tempfile.mkdtemp()
        cls.temp_path = Path(cls.temp_dir)

        # Create sample files for each supported format
        cls.pdf_file = cls.temp_path / "sample.pdf"
        cls.docx_file = cls.temp_path / "sample.docx"
        cls.pptx_file = cls.temp_path / "sample.pptx"
        cls.txt_file = cls.temp_path / "sample.txt"
        cls.md_file = cls.temp_path / "sample.md"
        cls.unsupported_file = cls.temp_path / "sample.xyz"

        # Create PDF
        doc = fitz.open()
        page = doc.new_page()
        page.insert_text((50, 50), "DocuMind-AI Multi-Format Support Test PDF document content.")
        doc.save(str(cls.pdf_file))
        doc.close()

        # Create DOCX
        docx_doc = docx.Document()
        docx_doc.add_heading("DocuMind DOCX Document", level=1)
        docx_doc.add_paragraph("This is a test paragraph for DOCX format ingestion in DocuMind-AI pipeline.")
        docx_doc.save(str(cls.docx_file))

        # Create PPTX
        prs = Presentation()
        slide = prs.slides.add_slide(prs.slide_layouts[0])
        title = slide.shapes.title
        subtitle = slide.placeholders[1]
        title.text = "DocuMind PPTX Presentation"
        subtitle.text = "Testing PowerPoint slide text extraction for RAG indexing."
        prs.save(str(cls.pptx_file))

        # Create TXT
        cls.txt_file.write_text("DocuMind-AI handles plain text files seamlessly across the pipeline.", encoding="utf-8")

        # Create MD
        cls.md_file.write_text("# DocuMind Markdown\n\n* High performance text ingestion.\n* Semantic chunking and vector storage.", encoding="utf-8")

        # Create unsupported file
        cls.unsupported_file.write_text("Unsupported content", encoding="utf-8")

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.temp_dir, ignore_errors=True)

    def test_supported_extensions(self):
        self.assertIn(".pdf", SUPPORTED_EXTENSIONS)
        self.assertIn(".docx", SUPPORTED_EXTENSIONS)
        self.assertIn(".pptx", SUPPORTED_EXTENSIONS)
        self.assertIn(".txt", SUPPORTED_EXTENSIONS)
        self.assertIn(".md", SUPPORTED_EXTENSIONS)

    def test_extract_text_pdf(self):
        result = extract_text(self.pdf_file)
        self.assertEqual(result["metadata"]["extension"], ".pdf")
        self.assertIn("DocuMind-AI Multi-Format Support Test PDF", result["text"])
        self.assertEqual(result["page_count"], 1)

    def test_extract_text_docx(self):
        result = extract_text(self.docx_file)
        self.assertEqual(result["metadata"]["extension"], ".docx")
        self.assertIn("DOCX format ingestion in DocuMind-AI pipeline", result["text"])

    def test_extract_text_pptx(self):
        result = extract_text(self.pptx_file)
        self.assertEqual(result["metadata"]["extension"], ".pptx")
        self.assertIn("Testing PowerPoint slide text extraction", result["text"])
        self.assertEqual(result["slide_count"], 1)

    def test_extract_text_txt(self):
        result = extract_text(self.txt_file)
        self.assertEqual(result["metadata"]["extension"], ".txt")
        self.assertIn("handles plain text files seamlessly", result["text"])

    def test_extract_text_md(self):
        result = extract_text(self.md_file)
        self.assertEqual(result["metadata"]["extension"], ".md")
        self.assertIn("# DocuMind Markdown", result["text"])

    def test_unsupported_extension_rejection(self):
        with self.assertRaises(ValueError) as ctx:
            extract_text(self.unsupported_file)
        self.assertIn("Unsupported file type", str(ctx.exception))

    def test_empty_file_handling(self):
        empty_file = self.temp_path / "empty.txt"
        empty_file.write_text("", encoding="utf-8")
        with self.assertRaises(ValueError) as ctx:
            extract_text(empty_file)
        self.assertIn("Empty document", str(ctx.exception))

    def test_ingest_document_all_formats(self):
        files_to_test = [
            (self.pdf_file, ".pdf"),
            (self.docx_file, ".docx"),
            (self.pptx_file, ".pptx"),
            (self.txt_file, ".txt"),
            (self.md_file, ".md")
        ]

        for file_path, expected_ext in files_to_test:
            with self.subTest(format=expected_ext):
                res = ingest_document(file_path)
                self.assertEqual(res["status"], "success")
                self.assertEqual(res["extension"], expected_ext)
                self.assertGreater(res["chunks"], 0)

                # Verify SQLite persistence
                docs = get_documents()
                filenames = [d["filename"] for d in docs]
                self.assertIn(file_path.name, filenames)

                # Verify ChromaDB retrieval
                retrieved = retrieve_chunks("DocuMind", top_k=5)
                self.assertTrue(len(retrieved.get("documents", [[]])[0]) > 0)

                # Cleanup test document from stores
                delete_document(file_path.name)
                delete_document_metadata(file_path.name)


if __name__ == "__main__":
    unittest.main()
