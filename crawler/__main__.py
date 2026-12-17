"""命令列入口，用法見 crawler/README.md。"""

import argparse
import logging
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from .collect import CollectStats, collect
from .datasets import collect_datasets
from .discover import discover_feed, discover_listing, discover_sitemap
from .fetcher import CrawlError, Fetcher
from .sources import Source, SourceConfigError, load_sources


logger = logging.getLogger('crawler')

# 私有資料 repo，依 README「訓練資料」clone 在主專案旁邊；原始輸出放在它被 Git 忽略的 raw/<來源>/<批次>.jsonl
DATA_REPO = Path('../WebFinalProject_TrainingData')
BATCH_PATTERN = re.compile(r'^[A-Za-z0-9][A-Za-z0-9._-]*$')


def batch_name(value: str) -> str:
    if not BATCH_PATTERN.match(value):
        raise argparse.ArgumentTypeError('批次名稱只能用英數字、.、-、_，例如 2026-12-10')
    return value


def raw_output(source: Source, batch: str) -> Path:
    return DATA_REPO / 'raw' / source.id / f'{batch}.jsonl'


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog='python -m crawler', description='從已授權的來源蒐集日記語料，存成 JSON Lines'
    )
    parser.add_argument('--sources', type=Path, required=True, help='來源設定檔（JSON），格式見 crawler/README.md')
    parser.add_argument('--source', action='append', default=[], help='只蒐集指定的來源 id，可重複指定；預設全部')
    parser.add_argument(
        '--batch',
        type=batch_name,
        default=datetime.now(timezone.utc).strftime('%Y-%m-%d'),
        help='批次名稱；預設今天（UTC）',
    )
    parser.add_argument('--dataset-version', help='寫入每筆紀錄的版本；預設同批次名稱，前處理交付時改為 vNNN')
    parser.add_argument(
        '-o', '--output', type=Path, help='所有來源寫到同一個檔案；預設每個來源寫到資料 repo 的 raw/<來源>/<批次>.jsonl'
    )
    parser.add_argument('--limit', type=int, help='每個來源這次最多下載幾則')
    parser.add_argument('--interval', type=float, default=1.0, help='同一網站兩次請求的最小間隔秒數')
    return parser


def gather_urls(source: Source, fetcher: Fetcher) -> tuple[list[str], int]:
    """整理來源直接指定的網址和自動找到的網址。回傳 (網址, 讀取失敗的入口數)。"""
    urls = list(source.urls)
    entries = (
        [(discover_feed, u) for u in source.feeds]
        + [(discover_sitemap, u) for u in source.sitemaps]
        + [(lambda f, u: discover_listing(f, u, source.link_pattern), u) for u in source.listings]
    )
    failed = 0
    for discover, entry in entries:
        try:
            found = discover(fetcher, entry)
        except CrawlError as exc:
            logger.warning('無法讀取 %s：%s', entry, exc)
            failed += 1
            continue
        logger.info('從 %s 找到 %d 個網址', entry, len(found))
        urls += found
    return urls, failed


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    try:
        sources = load_sources(args.sources)
    except (OSError, SourceConfigError) as exc:
        parser.error(str(exc))
    unknown = [source_id for source_id in args.source if source_id not in sources]
    if unknown:
        parser.error(f'找不到來源：{", ".join(unknown)}')
    selected = [sources[source_id] for source_id in args.source] or list(sources.values())
    if args.output is None and not DATA_REPO.is_dir():
        parser.error(
            f'找不到資料 repo {DATA_REPO.as_posix()}。請依 README「訓練資料」把 WebFinalProject_TrainingData '
            'clone 到主專案旁邊，並在主專案根目錄執行；或用 -o 指定輸出檔。'
        )
    dataset_version = args.dataset_version or args.batch

    logging.basicConfig(level=logging.INFO, format='%(levelname)s %(message)s')
    fetcher = Fetcher(min_interval=args.interval)
    total_added = total_failed = 0
    for source in selected:
        if args.output is None:
            output = raw_output(source, args.batch)
            # 同一來源先前的批次也算已蒐集，新批次只放新的日記
            history = [path for path in sorted(output.parent.glob('*.jsonl')) if path != output]
        else:
            output, history = args.output, []
        stats, failed_entries = CollectStats(), 0
        if source.datasets:
            stats, failed_entries = collect_datasets(
                source, output, fetcher, dataset_version=dataset_version, limit=args.limit, history=history
            )
        if source.urls or source.feeds or source.sitemaps or source.listings:
            urls, failed_urls = gather_urls(source, fetcher)
            remaining = None if args.limit is None else max(args.limit - stats.added, 0)
            page_stats = collect(
                source, urls, output, fetcher, dataset_version=dataset_version, limit=remaining, history=history
            )
            for name in ('added', 'skipped', 'duplicate', 'failed'):
                setattr(stats, name, getattr(stats, name) + getattr(page_stats, name))
            failed_entries += failed_urls
        print(
            f'[{source.id}] 新增 {stats.added} 則，已蒐集過略過 {stats.skipped} 則，'
            f'內容重複 {stats.duplicate} 則，失敗 {stats.failed} 則，入口讀取失敗 {failed_entries} 個。'
            f'輸出：{output.as_posix()}'
        )
        total_added += stats.added
        total_failed += stats.failed + failed_entries
    return 1 if total_failed and not total_added else 0


if __name__ == '__main__':
    sys.exit(main())
