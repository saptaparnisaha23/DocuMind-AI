import unittest
import tempfile
import shutil
from pathlib import Path
from fastapi.testclient import TestClient

from app.api import app
import fitz
import docx
from pptx import Presentation


class TestAPIEndpoints(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.temp_dir = tempfile.mkdtemp()
        cls.temp_path = Path(cls.temp_dir)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.temp_dir, ignore_errors=True)

    def test_health_endpoint(self):
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertTrue(data.get("success"))
        self.assertEqual(data.get("status"), "healthy")

    def test_upload_unsupported_extension(self):
        files = [
            ("files", ("test.invalid", b"some binary data", "application/octet-stream"))
        ]
        response = self.client.post("/upload", files=files)
        self.assertEqual(response.status_code, 400)
        self.assertIn("Unsupported file type", response.json().get("detail", ""))

    def test_upload_and_list_docx(self):
        docx_path = self.temp_path / "api_test.docx"

        doc = docx.Document()
        doc.add_heading("API Integration Test DOCX", level=1)
        doc.add_paragraph("DocuMind-AI RAG pipeline API upload test for DOCX files.")
        doc.save(str(docx_path))

        with open(docx_path, "rb") as f:
            files = [("files", ("api_test.docx", f, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"))]
            response = self.client.post("/upload", files=files)

        self.assertEqual(response.status_code, 200)
        res_data = response.json()
        self.assertTrue(res_data.get("success"))
        docs = res_data.get("documents", [])
        self.assertEqual(len(docs), 1)
        self.assertEqual(docs[0]["filename"], "api_test.docx")
        self.assertEqual(docs[0]["document_type"], "Microsoft Word Document")
        self.assertEqual(docs[0]["status"], "success")

        # Test GET /documents
        list_res = self.client.get("/documents")
        self.assertEqual(list_res.status_code, 200)
        documents_list = list_res.json().get("documents", [])
        self.assertIn("api_test.docx", documents_list)

        # Test DELETE /documents/{filename}
        del_res = self.client.delete("/documents/api_test.docx")
        self.assertEqual(del_res.status_code, 200)
        self.assertTrue(del_res.json().get("success"))


if __name__ == "__main__":
    unittest.main()
