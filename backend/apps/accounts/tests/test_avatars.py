"""Task 1.3 — avatar content validation. Pure Python + Pillow: runs without Django.

    python -m unittest apps.accounts.tests.test_avatars
"""
import io
import unittest

from PIL import Image

from apps.accounts.avatars import MAX_PIXELS, AvatarError, normalise_avatar


def _img(fmt="PNG", size=(800, 600), mode="RGB", color=(30, 120, 200), **save_kwargs):
    out = io.BytesIO()
    Image.new(mode, size, color).save(out, fmt, **save_kwargs)
    return out.getvalue()


class NormaliseAvatarTests(unittest.TestCase):
    def test_valid_png_jpeg_and_webp_become_a_small_jpeg(self):
        for fmt in ("PNG", "JPEG", "WEBP"):
            with self.subTest(fmt=fmt):
                result = normalise_avatar(_img(fmt))
                image = Image.open(io.BytesIO(result))
                self.assertEqual(image.format, "JPEG")
                self.assertLessEqual(max(image.size), 512)

    def test_transparent_png_is_flattened_not_rejected(self):
        result = normalise_avatar(_img("PNG", mode="RGBA", color=(255, 0, 0, 0)))
        self.assertEqual(Image.open(io.BytesIO(result)).mode, "RGB")

    def test_exif_metadata_is_stripped(self):
        exif = Image.Exif()
        exif[0x010F] = "SecretCameraMaker"  # Make
        exif[0x8825] = {1: "N"}  # a GPS block
        source = _img("JPEG", exif=exif)
        self.assertIn(b"SecretCameraMaker", source)
        self.assertNotIn(b"SecretCameraMaker", normalise_avatar(source))

    def test_a_text_file_with_an_image_name_is_rejected(self):
        with self.assertRaises(AvatarError):
            normalise_avatar(b"this is definitely not an image")

    def test_html_or_php_payload_is_rejected(self):
        for payload in (b"<html><script>alert(1)</script></html>", b"<?php system($_GET['c']); ?>"):
            with self.assertRaises(AvatarError):
                normalise_avatar(payload)

    def test_a_gif_is_not_an_allowed_type(self):
        with self.assertRaises(AvatarError):
            normalise_avatar(_img("GIF"))

    def test_bmp_and_tiff_are_not_allowed_types(self):
        for fmt in ("BMP", "TIFF"):
            with self.subTest(fmt=fmt), self.assertRaises(AvatarError):
                normalise_avatar(_img(fmt))

    def test_truncated_image_is_rejected(self):
        with self.assertRaises(AvatarError):
            normalise_avatar(_img("PNG")[:200])

    def test_valid_image_followed_by_junk_is_cleaned_not_stored_as_is(self):
        tainted = _img("PNG") + b"<?php evil(); ?>"
        result = normalise_avatar(tainted)  # decodes fine...
        self.assertNotIn(b"<?php", result)  # ...but the trailing payload never reaches storage

    def test_empty_upload_is_rejected(self):
        with self.assertRaises(AvatarError):
            normalise_avatar(b"")

    def test_oversized_upload_is_rejected_by_bytes(self):
        data = _img("PNG")
        with self.assertRaises(AvatarError) as ctx:
            normalise_avatar(data, max_bytes=len(data) - 1)
        self.assertIn("too large", str(ctx.exception))

    def test_upload_exactly_at_the_limit_is_accepted(self):
        data = _img("PNG", size=(40, 40))
        self.assertTrue(normalise_avatar(data, max_bytes=len(data)))

    def test_huge_dimensions_are_refused_before_decoding(self):
        side = int(MAX_PIXELS**0.5) + 50
        data = _img("PNG", size=(side, side), color=(1, 1, 1))  # compresses to a few KB
        with self.assertRaises(AvatarError):
            normalise_avatar(data, max_bytes=50 * 1024 * 1024)


if __name__ == "__main__":
    unittest.main()
