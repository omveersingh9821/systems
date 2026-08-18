"""S3-backed storage for original documents uploaded to the GenAI service."""

import asyncio
from functools import lru_cache
from pathlib import PurePath

import boto3
# Botocore is a low-level Python library used by AWS SDKs to communicate with AWS services.
from botocore.config import Config
from botocore.exceptions import ClientError

from app.core.config import get_settings

class S3DocumentStorage:
    def __init__(self):
        settings = get_settings()
        self.bucket = settings.s3_bucket_name
        self.region = settings.aws_region
        self._client = boto3.client(
            "s3",
            region_name=settings.aws_region,
            endpoint_url=settings.aws_endpoint_url or None,
            aws_access_key_id=settings.aws_access_key_id or None,
            aws_secret_access_key=settings.aws_secret_access_key or None,
            config=Config(s3={"addressing_style": "path"}),
        )

    async def ensure_bucket(self) -> None:
        """Create the configured bucket when it does not already exist."""
        await asyncio.to_thread(self._ensure_bucket_sync)

    def _ensure_bucket_sync(self) -> None:
        try:
            self._client.head_bucket(Bucket=self.bucket)
            return
        except ClientError as exc:
            status = exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode")
            code = exc.response.get("Error", {}).get("Code")
            if status not in (404,) and code not in ("404", "NoSuchBucket", "NotFound"):
                raise

        args = {"Bucket": self.bucket}
        if self.region != "us-east-1":
            args["CreateBucketConfiguration"] = {"LocationConstraint": self.region}
        try:
            self._client.create_bucket(**args)
        except ClientError as exc:
            # Another process may have created it between head and create.
            if exc.response.get("Error", {}).get("Code") not in (
                "BucketAlreadyOwnedByYou",
                "BucketAlreadyExists",
            ):
                raise

    @staticmethod
    def object_key(owner_id: str, document_id: str, filename: str) -> str:
        # PurePath.name strips client-supplied directories such as ../../.
        safe_name = PurePath(filename.replace("\\", "/")).name or "document"
        return f"users/{owner_id}/documents/{document_id}/{safe_name}"

    async def upload(
        self,
        *,
        owner_id: str,
        document_id: str,
        filename: str,
        content: bytes,
        content_type: str,
    ) -> str:
        key = self.object_key(owner_id, document_id, filename)
        await asyncio.to_thread(
            self._client.put_object,
            Bucket=self.bucket,
            Key=key,
            Body=content,
            ContentType=content_type or "application/octet-stream",
            Metadata={"document-id": document_id, "owner-id": owner_id},
            ServerSideEncryption="AES256",
        )
        return key

    async def delete(self, key: str) -> None:
        await asyncio.to_thread(self._client.delete_object, Bucket=self.bucket, Key=key)

    async def list_documents(self, *, owner_id: str) -> list[dict]:
        """List original files persisted for one authenticated owner."""
        prefix = f"users/{owner_id}/documents/"
        documents: list[dict] = []
        continuation_token = None

        while True:
            args = {"Bucket": self.bucket, "Prefix": prefix}
            if continuation_token:
                args["ContinuationToken"] = continuation_token
            response = await asyncio.to_thread(self._client.list_objects_v2, **args)

            for item in response.get("Contents", []):
                key = item["Key"]
                relative = key[len(prefix):]
                parts = relative.split("/", 1)
                if len(parts) != 2 or not parts[0] or not parts[1]:
                    continue
                document_id, filename = parts
                documents.append(
                    {
                        "document_id": document_id,
                        "filename": filename,
                        "object_key": key,
                        "file_size": item.get("Size", 0),
                        "last_modified": item.get("LastModified"),
                    }
                )

            if not response.get("IsTruncated"):
                break
            continuation_token = response.get("NextContinuationToken")

        return sorted(
            documents,
            key=lambda document: (
                document["last_modified"].timestamp()
                if document.get("last_modified")
                else 0
            ),
            reverse=True,
        )

    async def delete_document(self, *, owner_id: str, document_id: str) -> None:
        """Delete every object under a user's document prefix."""
        prefix = f"users/{owner_id}/documents/{document_id}/"
        response = await asyncio.to_thread(
            self._client.list_objects_v2, Bucket=self.bucket, Prefix=prefix
        )
        objects = [{"Key": item["Key"]} for item in response.get("Contents", [])]
        if objects:
            await asyncio.to_thread(
                self._client.delete_objects,
                Bucket=self.bucket,
                Delete={"Objects": objects, "Quiet": True},
            )

    async def document_exists(self, *, owner_id: str, document_id: str) -> bool:
        prefix = f"users/{owner_id}/documents/{document_id}/"
        response = await asyncio.to_thread(
            self._client.list_objects_v2,
            Bucket=self.bucket,
            Prefix=prefix,
            MaxKeys=1,
        )
        return bool(response.get("Contents"))


@lru_cache
def get_s3_storage() -> S3DocumentStorage:
    return S3DocumentStorage()
