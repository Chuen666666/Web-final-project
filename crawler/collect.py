"""把來源的日記網址蒐集成研究語料，並以 JSON Lines 儲存。"""

import json
import logging
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path

from .clean import normalize_text
from .fetcher import CrawlError, Fetcher
from .models import CorpusRecord, source_item_id
from .parser import extract_paragraphs
from .sources import Source


logger = logging.getLogger(__name__)


@dataclass
class CollectStats:
    added: int = 0
    skipped: int = 0
    duplicate: int = 0
    failed: int = 0


@dataclass
class SeenRecords:
    items: set[tuple[str, str]]
    hashes: set[str]


def load_seen(*paths: Path) -> SeenRecords:
    """讀取輸出檔（與先前批次）中已有的 (來源, 項目) 與內文雜湊，讓同一則日記只留一筆。"""
    seen = SeenRecords(items=set(), hashes=set())
    for path in paths:
        if not path.exists():
            continue
        with path.open(encoding='utf-8') as f:
            for line in f:
                if line.strip():
                    record = json.loads(line)
                    # 轉址前（來源列出的網址）與轉址後的網址都算已蒐集
                    seen.items.add((record['source_id'], record['source_item_id']))
                    seen.items.add((record['source_id'], source_item_id(record['source_url'])))
                    seen.hashes.add(record['content_sha256'])
    return seen


def crawl_entry(fetcher: Fetcher, source: Source, url: str, dataset_version: str) -> CorpusRecord:
    resp = fetcher.fetch(url)
    if not source.allows(resp.url):
        raise CrawlError(f'轉址到來源以外的網站，略過：{url} → {resp.url}')
    text = normalize_text(extract_paragraphs(resp.text))
    if not text:
        raise CrawlError(f'找不到日記內文（可能由 JavaScript 產生）：{url}')
    # source_item_id 用來源列出的網址，重跑時才認得出來；source_url 保留轉址後實際下載的網址
    return CorpusRecord(
        source_id=source.id,
        source_item_id=source_item_id(url),
        source_url=resp.url,
        usage_basis=source.usage_basis,
        dataset_version=dataset_version,
        text=text,
        language=source.language,
    )


def collect(
    source: Source,
    urls: Iterable[str],
    output: Path,
    fetcher: Fetcher | None = None,
    *,
    dataset_version: str,
    limit: int | None = None,
    history: Iterable[Path] = (),
) -> CollectStats:
    """蒐集同一來源的網址並附加到 output。

    output 與 history（同一來源先前批次的檔案）中已蒐集過的項目不再下載；
    內文和既有紀錄完全相同時不寫入。limit 限制這次最多下載幾則。
    """
    fetcher = fetcher or Fetcher()
    seen = load_seen(output, *history)
    output.parent.mkdir(parents=True, exist_ok=True)
    stats = CollectStats()
    fetched = 0
    with output.open('a', encoding='utf-8') as f:
        for url in dict.fromkeys(urls):
            if not source.allows(url):
                logger.warning('不屬於來源 %s 的網站，略過：%s', source.id, url)
                stats.failed += 1
                continue
            if (source.id, source_item_id(url)) in seen.items:
                stats.skipped += 1
                continue
            if limit is not None and fetched >= limit:
                logger.info('已達下載上限 %d 則，其餘留待下次', limit)
                break
            fetched += 1
            try:
                record = crawl_entry(fetcher, source, url, dataset_version)
            except CrawlError as exc:
                logger.warning('%s', exc)
                stats.failed += 1
                continue
            final_item = (record.source_id, source_item_id(record.source_url))
            if final_item in seen.items or record.content_sha256 in seen.hashes:
                stats.duplicate += 1
                continue
            f.write(json.dumps(record.to_dict(), ensure_ascii=False) + '\n')
            f.flush()
            seen.items.add((record.source_id, record.source_item_id))
            seen.items.add(final_item)
            seen.hashes.add(record.content_sha256)
            stats.added += 1
    return stats
