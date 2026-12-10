"""研究語料來源設定：每個來源都必須記錄擷取與訓練的授權依據。"""

import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit


SOURCE_ID = re.compile(r'^[a-z0-9][a-z0-9_-]*$')


class SourceConfigError(ValueError):
    """來源設定缺少必要欄位或格式錯誤。"""


@dataclass(frozen=True)
class Source:
    """一個已確認可擷取並用於模型訓練的語料來源。

    urls 是直接指定的日記網址；feeds、sitemaps、listings 用來自動找網址。
    只會下載 hosts 內網站的網址，hosts 未指定時由上述網址推得。
    """

    id: str
    name: str
    usage_basis: str
    language: str
    urls: list[str] = field(default_factory=list)
    feeds: list[str] = field(default_factory=list)
    sitemaps: list[str] = field(default_factory=list)
    listings: list[str] = field(default_factory=list)
    link_pattern: str | None = None
    hosts: frozenset[str] = frozenset()

    def allows(self, url: str) -> bool:
        return urlsplit(url).netloc in self.hosts


def _string_list(raw: dict, key: str, source_id: str) -> list[str]:
    value = raw.get(key, [])
    if not isinstance(value, list) or not all(isinstance(item, str) and item.strip() for item in value):
        raise SourceConfigError(f'來源 {source_id} 的 {key} 必須是網址清單')
    return [item.strip() for item in value]


def _required_text(raw: dict, key: str, source_id: str) -> str:
    value = raw.get(key)
    if not isinstance(value, str) or not value.strip():
        raise SourceConfigError(f'來源 {source_id} 缺少 {key}')
    return value.strip()


def parse_source(raw: dict) -> Source:
    source_id = raw.get('id')
    if not isinstance(source_id, str) or not SOURCE_ID.match(source_id):
        raise SourceConfigError(f'來源 id 只能使用小寫英數字、- 和 _：{source_id!r}')

    lists = {key: _string_list(raw, key, source_id) for key in ('urls', 'feeds', 'sitemaps', 'listings')}
    if not any(lists.values()):
        raise SourceConfigError(f'來源 {source_id} 至少要有 urls、feeds、sitemaps 或 listings 其中之一')

    hosts = raw.get('hosts') or [urlsplit(url).netloc for urls in lists.values() for url in urls]
    if not isinstance(hosts, list) or not all(isinstance(host, str) and host for host in hosts):
        raise SourceConfigError(f'來源 {source_id} 的 hosts 必須是網域清單')

    return Source(
        id=source_id,
        name=_required_text(raw, 'name', source_id),
        usage_basis=_required_text(raw, 'usage_basis', source_id),
        language=_required_text(raw, 'language', source_id),
        link_pattern=raw.get('link_pattern') or None,
        hosts=frozenset(hosts),
        **lists,
    )


def load_sources(path: Path) -> dict[str, Source]:
    """讀取來源設定檔（JSON 陣列），回傳 {來源 id: 來源}。"""
    try:
        raw = json.loads(path.read_text(encoding='utf-8'))
    except json.JSONDecodeError as exc:
        raise SourceConfigError(f'{path} 不是有效的 JSON：{exc}') from exc
    if not isinstance(raw, list):
        raise SourceConfigError(f'{path} 必須是來源設定的陣列')

    sources: dict[str, Source] = {}
    for item in raw:
        if not isinstance(item, dict):
            raise SourceConfigError(f'{path} 的每個來源都必須是物件')
        source = parse_source(item)
        if source.id in sources:
            raise SourceConfigError(f'來源 id 重複：{source.id}')
        sources[source.id] = source
    return sources
