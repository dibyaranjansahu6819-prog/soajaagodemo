from django.core.files.base import ContentFile
from django.test import TestCase, override_settings

from .storage import DatabaseStorage, MAX_FILE_BYTES


@override_settings(MEDIA_PUBLIC_ORIGIN="https://testserver")
class DatabaseStorageTests(TestCase):
    def test_public_and_private_files_are_separated(self):
        public = DatabaseStorage()
        private = DatabaseStorage(private=True)
        public_name = public.save("photo.jpg", ContentFile(b"public"))
        private_name = private.save("proof.jpg", ContentFile(b"private"))
        public_url = public.url(public_name).removeprefix("https://testserver")
        private_url = private.url(private_name).removeprefix("https://testserver")
        self.assertEqual(b"".join(self.client.get(public_url).streaming_content), b"public")
        self.assertEqual(b"".join(self.client.get(private_url).streaming_content), b"private")
        self.assertFalse(public.exists(private_name))
        self.assertFalse(private.exists(public_name))
        self.assertEqual(self.client.get(f"/api/v1/files/public/{private_name}/").status_code, 404)
        self.assertEqual(self.client.get(private_url + "invalid/").status_code, 404)
        self.assertEqual(self.client.get(private_url)["Cache-Control"], "private, no-store")

    def test_size_limit_and_delete(self):
        storage = DatabaseStorage()
        with self.assertRaises(ValueError):
            storage.save("large.bin", ContentFile(b"x" * (MAX_FILE_BYTES + 1)))
        name = storage.save("small.txt", ContentFile(b"hello"))
        storage.delete(name)
        self.assertFalse(storage.exists(name))
