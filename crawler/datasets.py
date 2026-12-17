"""把授權允許訓練的已發布資料集（CSV）整理成研究語料，與爬取的日記使用相同欄位與去重規則。"""

import csv
import io
import json
import logging
from collections.abc import Iterable, Iterator
from pathlib import Path
from urllib.parse import urlsplit

from .clean import normalize_text
from .collect import CollectStats, load_seen
from .fetcher import CrawlError, Fetcher
from .models import CorpusRecord
from .sources import DatasetFile, Source


logger = logging.getLogger(__name__)


def parse_dataset_rows(
    content: str, source: Source, dataset: DatasetFile, dataset_version: str
) -> Iterator[CorpusRecord | None]:
    """逐列轉成語料；內文是空的列回傳 None，讓呼叫端計為失敗。

    source_item_id 是檔案路徑加上列號（從 1 起算、不含標題列）。資料集網址應固定版本，列號才會穩定。
    """
    reader = csv.DictReader(io.StringIO(content.lstrip('﻿'), newline=''))
    columns = [dataset.text_column] + ([dataset.label_column] if dataset.label_column else [])
    missing = [column for column in columns if column not in (reader.fieldnames or [])]
    if missing:
        raise CrawlError(f'{dataset.url} 缺少欄位：{", ".join(missing)}')

    path = urlsplit(dataset.url).path
    for row_number, row in enumerate(reader, start=1):
        text = normalize_text([row[dataset.text_column] or ''])
        if not text:
            yield None
            continue
        label = (row[dataset.label_column] or '').strip() if dataset.label_column else ''
        yield CorpusRecord(
            source_id=source.id,
            source_item_id=f'{path}#row-{row_number}',
            source_url=f'{dataset.url}#row-{row_number}',
            usage_basis=source.usage_basis,
            dataset_version=dataset_version,
            text=text,
            language=source.language,
            label=label or None,
        )


def collect_datasets(
    source: Source,
    output: Path,
    fetcher: Fetcher | None = None,
    *,
    dataset_version: str,
    limit: int | None = None,
    history: Iterable[Path] = (),
) -> tuple[CollectStats, int]:
    """下載來源的資料集檔案並附加到 output。回傳 (統計, 讀取失敗的檔案數)。

    已在 output 或 history 中的列不再寫入；內文和既有紀錄相同時計為重複。limit 限制這次最多寫入幾則。
    """
    fetcher = fetcher or Fetcher()
    seen = load_seen(output, *history)
    output.parent.mkdir(parents=True, exist_ok=True)
    stats = CollectStats()
    failed_files = 0
    with output.open('a', encoding='utf-8') as f:
        for dataset in source.datasets:
            if not source.allows(dataset.url):
                logger.warning('不屬於來源 %s 的網站，略過：%s', source.id, dataset.url)
                failed_files += 1
                continue
            try:
                resp = fetcher.fetch(dataset.url)
                if not source.allows(resp.url):
                    raise CrawlError(f'轉址到來源以外的網站，略過：{dataset.url} → {resp.url}')
                # 資料集檔案依規定是 UTF-8，不依賴自動判斷編碼
                rows = list(parse_dataset_rows(resp.content.decode('utf-8'), source, dataset, dataset_version))
            except (CrawlError, UnicodeDecodeError) as exc:
                logger.warning('無法讀取資料集 %s：%s', dataset.url, exc)
                failed_files += 1
                continue
            for record in rows:
                if record is None:
                    stats.failed += 1
                    continue
                if (record.source_id, record.source_item_id) in seen.items:
                    stats.skipped += 1
                    continue
                if limit is not None and stats.added >= limit:
                    logger.info('已達上限 %d 則，其餘留待下次', limit)
                    return stats, failed_files
                if record.content_sha256 in seen.hashes:
                    stats.duplicate += 1
                    continue
                f.write(json.dumps(record.to_dict(), ensure_ascii=False) + '\n')
                seen.items.add((record.source_id, record.source_item_id))
                seen.hashes.add(record.content_sha256)
                stats.added += 1
            f.flush()
    return stats, failed_files
