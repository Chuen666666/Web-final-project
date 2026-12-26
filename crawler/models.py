"""研究語料紀錄，欄位依照 docs/database.md 的研究語料建議欄位。"""

import hashlib
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from urllib.parse import urlsplit


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def content_hash(text: str) -> str:
    return hashlib.sha256(text.encode('utf-8')).hexdigest()


def source_item_id(url: str) -> str:
    """以網址的路徑與查詢字串當作來源內的項目識別碼（去掉網域與 #片段）。"""
    parts = urlsplit(url)
    path = parts.path or '/'
    return f'{path}?{parts.query}' if parts.query else path


@dataclass(frozen=True)
class CorpusRecord:
    """一則研究語料。

    group_key 與 label 由前處理和標註階段填入，爬蟲先留空。
    content_sha256 是額外欄位，用來找出不同網址的重複內容。
    """

    source_id: str
    source_item_id: str
    source_url: str
    usage_basis: str
    dataset_version: str
    text: str
    language: str
    collected_at: str = field(default_factory=utc_now_iso)
    group_key: str | None = None
    label: str | None = None

    @property
    def content_sha256(self) -> str:
        return content_hash(self.text)

    def to_dict(self) -> dict:
        data = asdict(self)
        data['content_sha256'] = self.content_sha256
        return data
