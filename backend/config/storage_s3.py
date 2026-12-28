from django.core.exceptions import ImproperlyConfigured


def configure_storages(storages, env, required):
    public = required("AWS_STORAGE_BUCKET_NAME")
    private = required("AWS_PRIVATE_STORAGE_BUCKET_NAME")
    if public == private:
        raise ImproperlyConfigured("Private uploads require a separate private storage bucket.")
    common = {
        "access_key": required("AWS_ACCESS_KEY_ID"),
        "secret_key": required("AWS_SECRET_ACCESS_KEY"),
        "endpoint_url": env("AWS_S3_ENDPOINT_URL") or None,
        "region_name": env("AWS_S3_REGION_NAME") or None,
        "default_acl": None,
        "file_overwrite": False,
    }
    backend = "storages.backends.s3.S3Storage"
    return {
        **storages,
        "default": {"BACKEND": backend, "OPTIONS": {
            **common, "bucket_name": public, "custom_domain": env("AWS_S3_CUSTOM_DOMAIN") or None,
            "querystring_auth": False, "object_parameters": {"CacheControl": "public, max-age=31536000"},
        }},
        "private": {"BACKEND": backend, "OPTIONS": {
            **common, "bucket_name": private, "custom_domain": None,
            "querystring_auth": True, "querystring_expire": 300,
        }},
    }
