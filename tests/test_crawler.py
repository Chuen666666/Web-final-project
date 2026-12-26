"""爬蟲模組測試：使用合成日記與假的 HTTP session，不連到真實網站。"""

import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import requests

from crawler import (
    CollectStats,
    CrawlError,
    DisallowedByRobotsError,
    Fetcher,
    SourceConfigError,
    collect,
    collect_datasets,
    discover_listing,
    discover_sitemap,
    extract_paragraphs,
    load_sources,
    mask_personal_info,
    normalize_text,
    parse_dataset_rows,
    parse_feed,
    parse_links,
    parse_source,
    source_item_id,
)
from crawler.__main__ import main


# 合成日記：內容由專案編寫，不是真實使用者的日記
ENTRY_HTML = """
<html><head><title>十二月三日</title><script>var x = 1;</script></head>
<body>
  <nav><p>首頁 日記列表</p></nav>
  <article>
    <p>今天早上下雨，出門前有點煩躁。</p>
    <p>午餐和同學聊天之後，心情好多了。</p>
    <p>有事可以寄信到 someone@example.com 或打 0912-345-678。</p>
    <div class="comments"><p>路人留言：加油！</p></div>
  </article>
  <footer><p>版權所有 2026</p></footer>
</body></html>
"""

SECOND_ENTRY_HTML = '<article><p>晚上寫完報告，覺得很踏實。</p></article>'

BASE = 'https://diary.example.com'
URL = f'{BASE}/entries/1'
URL2 = f'{BASE}/entries/2'
ROBOTS = f'{BASE}/robots.txt'

SOURCE_CONFIG = {
    'id': 'synthetic-diary',
    'name': '合成日記',
    'usage_basis': '測試用合成資料',
    'language': 'zh-Hant',
    'urls': [URL],
}


class FakeResponse:
    def __init__(self, url, status_code=200, text='', headers=None):
        self.url = url
        self.status_code = status_code
        self.text = text
        self.content = text.encode('utf-8')
        self.headers = headers or {}
        self.encoding = 'utf-8'
        self.apparent_encoding = 'utf-8'


class FakeSession:
    """依網址回傳預先設定的回應；值為清單時依序回傳，用來模擬重試。"""

    def __init__(self, routes):
        self.routes = {url: list(r) if isinstance(r, list) else [r] for url, r in routes.items()}
        self.headers = {}
        self.calls = []

    def get(self, url, timeout):
        assert timeout > 0
        self.calls.append(url)
        responses = self.routes.get(url)
        if not responses:
            return FakeResponse(url, 404)
        item = responses.pop(0) if len(responses) > 1 else responses[0]
        if isinstance(item, Exception):
            raise item
        return item


class FakeClock:
    def __init__(self):
        self.now = 0.0
        self.sleeps = []

    def time(self):
        return self.now

    def sleep(self, seconds):
        self.sleeps.append(seconds)
        self.now += seconds


def make_fetcher(routes, **kwargs):
    clock = FakeClock()
    session = FakeSession(routes)
    fetcher = Fetcher(session=session, sleep=clock.sleep, clock=clock.time, **kwargs)
    return fetcher, session, clock


def read_records(path):
    return [json.loads(line) for line in path.read_text(encoding='utf-8').splitlines()]


class ParserAndCleanTests(unittest.TestCase):
    def test_extract_paragraphs_drops_navigation_footer_and_comments(self):
        paragraphs = extract_paragraphs(ENTRY_HTML)
        self.assertEqual(paragraphs[0], '今天早上下雨，出門前有點煩躁。')
        self.assertEqual(len(paragraphs), 3)
        joined = '\n'.join(paragraphs)
        for noise in ('首頁', '版權', '路人留言'):
            self.assertNotIn(noise, joined)

    def test_extract_paragraphs_reads_text_outside_p_tags_and_drops_link_only_blocks(self):
        # 仿照真實網站：內文放在 <div>，頁首是只有連結的段落
        html = """
        <html><body>
          <div class="header-box"><p><a href="/">日記站</a></p><p><a href="/login">Login</a></p></div>
          <div class="entry">
            <h3>十二月四日</h3>
            <p><strong>天氣：</strong><span>陰天</span></p>
            <div class="entry-body">今天一整天都在下雨，我待在家裡看書。<br>晚上和朋友通電話，聊得很開心。</div>
            <p>今天讀了<a href="/books/1">這本書</a>，很喜歡。</p>
          </div>
        </body></html>
        """
        self.assertEqual(
            extract_paragraphs(html),
            [
                '十二月四日',
                '天氣：陰天',
                '今天一整天都在下雨，我待在家裡看書。',
                '晚上和朋友通電話，聊得很開心。',
                '今天讀了這本書，很喜歡。',
            ],
        )

    def test_extract_paragraphs_keeps_document_order_for_mixed_blocks(self):
        html = '<article>第一段直接寫在 article 裡。<p>第二段。</p>第三段接在後面。</article>'
        self.assertEqual(extract_paragraphs(html), ['第一段直接寫在 article 裡。', '第二段。', '第三段接在後面。'])

    def test_extract_paragraphs_keeps_spaces_between_inline_tags(self):
        html = '<article><p><strong>Born:</strong> <span>March 14, 1879</span>\n<span>in Ulm</span></p></article>'
        self.assertEqual(extract_paragraphs(html), ['Born: March 14, 1879 in Ulm'])

    def test_mask_personal_info(self):
        text = (
            '信箱 a.b@example.com、手機 0912-345-678、市話 (02) 2345-6789、'
            '國際 +886 912 345 678、網址 https://example.com/me。'
        )
        masked = mask_personal_info(text)
        self.assertEqual(masked, '信箱 [EMAIL]、手機 [PHONE]、市話 [PHONE]、國際 [PHONE]、網址 [URL]。')

    def test_mask_keeps_dates_and_short_numbers(self):
        text = '2026-12-03 早上 7 點，走了 3000 步'
        self.assertEqual(mask_personal_info(text), text)

    def test_normalize_text_joins_paragraphs_and_collapses_spaces(self):
        self.assertEqual(normalize_text(['  第一段　　有空白 ', '', '第二段']), '第一段 有空白\n第二段')

    def test_source_item_id_ignores_host_and_fragment(self):
        self.assertEqual(source_item_id('https://a.example/entries/1#top'), '/entries/1')
        self.assertEqual(source_item_id('https://a.example/view?id=9'), '/view?id=9')


class SourceConfigTests(unittest.TestCase):
    def test_parse_source_derives_hosts(self):
        source = parse_source(SOURCE_CONFIG)
        self.assertEqual(source.hosts, frozenset({'diary.example.com'}))
        self.assertTrue(source.allows(URL))
        self.assertFalse(source.allows('https://other.example/entries/1'))

    def test_source_requires_usage_basis_and_language(self):
        for key in ('usage_basis', 'language', 'name'):
            with self.subTest(key=key), self.assertRaises(SourceConfigError):
                parse_source({**SOURCE_CONFIG, key: ' '})

    def test_source_requires_an_entry_point_and_valid_id(self):
        with self.assertRaises(SourceConfigError):
            parse_source({**SOURCE_CONFIG, 'urls': []})
        with self.assertRaises(SourceConfigError):
            parse_source({**SOURCE_CONFIG, 'id': 'Bad ID'})

    def test_load_sources_rejects_duplicate_ids(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'sources.json'
            path.write_text(json.dumps([SOURCE_CONFIG, SOURCE_CONFIG]), encoding='utf-8')
            with self.assertRaises(SourceConfigError):
                load_sources(path)

    def test_example_sources_file_is_valid(self):
        example = Path(__file__).resolve().parents[1] / 'crawler' / 'sources.example.json'
        sources = load_sources(example)
        self.assertEqual(list(sources), ['example-diary'])


class FetcherTests(unittest.TestCase):
    def test_fetch_respects_robots_disallow(self):
        fetcher, session, _ = make_fetcher({ROBOTS: FakeResponse(ROBOTS, text='User-agent: *\nDisallow: /entries/')})
        with self.assertRaises(DisallowedByRobotsError):
            fetcher.fetch(URL)
        self.assertNotIn(URL, session.calls)

    def test_missing_robots_allows_crawl(self):
        fetcher, _, _ = make_fetcher({URL: FakeResponse(URL, text=ENTRY_HTML)})
        self.assertEqual(fetcher.fetch(URL).status_code, 200)

    def test_unreachable_robots_blocks_crawl(self):
        fetcher, _, _ = make_fetcher({ROBOTS: requests.ConnectionError('down'), URL: FakeResponse(URL, text='x')})
        self.assertFalse(fetcher.allowed(URL))

    def test_rate_limit_waits_between_requests_to_same_host(self):
        fetcher, _, clock = make_fetcher({URL: FakeResponse(URL, text=ENTRY_HTML)}, min_interval=2.0)
        fetcher.fetch(URL)  # robots.txt 與日記各一次請求
        self.assertEqual(clock.sleeps, [2.0])

    def test_retries_on_server_error_then_succeeds(self):
        responses = [FakeResponse(URL, 503, headers={'Retry-After': '5'}), FakeResponse(URL, text=ENTRY_HTML)]
        fetcher, _, clock = make_fetcher({URL: responses}, min_interval=0)
        self.assertEqual(fetcher.fetch(URL).status_code, 200)
        self.assertIn(5.0, clock.sleeps)

    def test_gives_up_after_max_retries(self):
        fetcher, session, _ = make_fetcher({URL: FakeResponse(URL, 500)}, min_interval=0, max_retries=2)
        with self.assertRaises(CrawlError):
            fetcher.fetch(URL)
        self.assertEqual(session.calls.count(URL), 3)

    def test_client_error_is_not_retried(self):
        fetcher, session, _ = make_fetcher({URL: FakeResponse(URL, 404)}, min_interval=0)
        with self.assertRaises(CrawlError):
            fetcher.fetch(URL)
        self.assertEqual(session.calls.count(URL), 1)


class CollectTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.output = Path(self.tmp.name) / 'raw' / 'corpus.jsonl'
        self.source = parse_source(SOURCE_CONFIG)

    def run_collect(self, routes, urls, **kwargs):
        fetcher, session, _ = make_fetcher(routes, min_interval=0)
        stats = collect(self.source, urls, self.output, fetcher, dataset_version='v0-test', **kwargs)
        return stats, session

    def test_record_has_corpus_fields_and_rerun_keeps_one_entry(self):
        empty = f'{BASE}/entries/empty'
        routes = {URL: FakeResponse(URL, text=ENTRY_HTML), empty: FakeResponse(empty, text='<html></html>')}

        stats, _ = self.run_collect(routes, [URL, empty])
        self.assertEqual(stats, CollectStats(added=1, failed=1))

        # 重跑：同一則日記不再下載，也不再寫入
        stats, session = self.run_collect(routes, [URL, f'{URL}#comments'])
        self.assertEqual(stats, CollectStats(skipped=2))
        self.assertEqual(session.calls, [])

        records = read_records(self.output)
        self.assertEqual(len(records), 1)
        record = records[0]
        self.assertEqual(record['source_id'], 'synthetic-diary')
        self.assertEqual(record['source_item_id'], '/entries/1')
        self.assertEqual(record['source_url'], URL)
        self.assertEqual(record['usage_basis'], '測試用合成資料')
        self.assertEqual(record['dataset_version'], 'v0-test')
        self.assertEqual(record['language'], 'zh-Hant')
        self.assertTrue(record['collected_at'].endswith('+00:00'))
        self.assertIsNone(record['group_key'])
        self.assertIsNone(record['label'])
        self.assertEqual(len(record['content_sha256']), 64)
        self.assertIn('[EMAIL]', record['text'])
        self.assertIn('[PHONE]', record['text'])
        self.assertNotIn('someone@example.com', record['text'])

    def test_same_text_at_another_url_is_not_written_twice(self):
        routes = {URL: FakeResponse(URL, text=ENTRY_HTML), URL2: FakeResponse(URL2, text=ENTRY_HTML)}
        stats, _ = self.run_collect(routes, [URL, URL2])
        self.assertEqual(stats, CollectStats(added=1, duplicate=1))

    def test_urls_outside_the_source_are_not_fetched(self):
        outside = 'https://other.example/entries/1'
        stats, session = self.run_collect({}, [outside])
        self.assertEqual(stats, CollectStats(failed=1))
        self.assertEqual(session.calls, [])

    def test_redirect_outside_the_source_is_rejected(self):
        routes = {URL: FakeResponse('https://other.example/landing', text=ENTRY_HTML)}
        stats, _ = self.run_collect(routes, [URL])
        self.assertEqual(stats, CollectStats(failed=1))
        self.assertFalse(self.output.read_text(encoding='utf-8'))

    def test_redirected_entry_is_recognized_on_rerun(self):
        # 列表頁連到 /entries/1，網站轉址到 /entries/1/；重跑時不能再下載，否則 --limit 會一直卡在同幾則
        final = f'{URL}/'
        routes = {URL: FakeResponse(final, text=ENTRY_HTML), URL2: FakeResponse(URL2, text=SECOND_ENTRY_HTML)}
        stats, _ = self.run_collect(routes, [URL, URL2], limit=1)
        self.assertEqual(stats, CollectStats(added=1))
        record = read_records(self.output)[0]
        self.assertEqual(record['source_item_id'], '/entries/1')
        self.assertEqual(record['source_url'], final)

        stats, session = self.run_collect(routes, [URL, URL2], limit=1)
        self.assertEqual(stats, CollectStats(added=1, skipped=1))
        self.assertNotIn(URL, session.calls)

        # 其他頁面直接連到轉址後的網址，也認得是同一則
        stats, session = self.run_collect(routes, [final])
        self.assertEqual(stats, CollectStats(skipped=1))
        self.assertEqual(session.calls, [])

    def test_limit_leaves_rest_for_next_run(self):
        routes = {URL: FakeResponse(URL, text=ENTRY_HTML), URL2: FakeResponse(URL2, text=SECOND_ENTRY_HTML)}
        stats, _ = self.run_collect(routes, [URL, URL2], limit=1)
        self.assertEqual(stats, CollectStats(added=1))
        stats, _ = self.run_collect(routes, [URL, URL2], limit=1)
        self.assertEqual(stats, CollectStats(added=1, skipped=1))


RSS = """<?xml version="1.0"?>
<rss version="2.0"><channel><title>站名</title><link>https://diary.example.com/</link>
  <item><title>A</title><link>https://diary.example.com/entries/1</link></item>
  <item><title>B</title><link> https://diary.example.com/entries/2 </link></item>
</channel></rss>"""

ATOM = """<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>站名</title>
  <link href="https://diary.example.com/"/>
  <entry><title>A</title><link rel="self" href="https://diary.example.com/api/1"/>
    <link href="https://diary.example.com/entries/1"/></entry>
</feed>"""


class DiscoverTests(unittest.TestCase):
    def test_parse_feed_reads_rss_and_atom_item_links(self):
        self.assertEqual(parse_feed(RSS), [URL, URL2])
        self.assertEqual(parse_feed(ATOM), [URL])

    def test_discover_sitemap_follows_index(self):
        index_url = f'{BASE}/sitemap.xml'
        child_url = f'{BASE}/sitemap-entries.xml'
        ns = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'
        routes = {
            index_url: FakeResponse(
                index_url, text=f'<sitemapindex {ns}><sitemap><loc>{child_url}</loc></sitemap></sitemapindex>'
            ),
            child_url: FakeResponse(
                child_url, text=f'<urlset {ns}><url><loc>{URL}</loc></url><url><loc>{URL}</loc></url></urlset>'
            ),
        }
        fetcher, _, _ = make_fetcher(routes, min_interval=0)
        self.assertEqual(discover_sitemap(fetcher, index_url), [URL])

    def test_parse_links_keeps_same_site_links_matching_pattern(self):
        html = """
          <a href="/entries/1">一</a> <a href="entries/2#comments">二</a> <a href="/about">關於</a>
          <a href="https://other.example/entries/3">外站</a> <a href="mailto:a@example.com">信箱</a>
        """
        links = parse_links(html, f'{BASE}/', r'/entries/\d+$')
        self.assertEqual(links, [URL, URL2])
        self.assertIn(f'{BASE}/about', parse_links(html, f'{BASE}/'))

    def test_discover_listing_removes_duplicates(self):
        page = f'{BASE}/entries'
        routes = {page: FakeResponse(page, text='<a href="/entries/1">a</a><a href="/entries/1">b</a>')}
        fetcher, _, _ = make_fetcher(routes, min_interval=0)
        self.assertEqual(discover_listing(fetcher, page), [URL])


# 合成的資料集 CSV：內容由專案編寫，格式仿照 Hugging Face 上的 CSV 資料集
DATASET_URL = 'https://data.example.com/datasets/demo/raw/abc123/data.csv'
DATASET_CSV = (
    '\ufefftext,emotion\n'
    '今天考完試，終於可以好好睡一覺。,開心語調\n'
    '"明天要上台報告，有點擔心,怕會忘詞",關切語調\n'
    ',平淡語氣\n'
    '今天考完試，終於可以好好睡一覺。,開心語調\n'
    '有事寄信到 someone@example.com,平淡語氣\n'
)
DATASET_SOURCE = {
    'id': 'synthetic-dataset',
    'name': '合成資料集',
    'usage_basis': '測試用合成資料',
    'language': 'zh-Hant',
    'datasets': [{'url': DATASET_URL, 'text_column': 'text', 'label_column': 'emotion'}],
}


class DatasetTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.output = Path(self.tmp.name) / 'raw' / 'synthetic-dataset' / 'b1.jsonl'
        self.source = parse_source(DATASET_SOURCE)

    def run_collect(self, routes, **kwargs):
        fetcher = make_fetcher(routes, min_interval=0)[0]
        return collect_datasets(self.source, self.output, fetcher, dataset_version='v0-test', **kwargs)

    def test_dataset_source_needs_url_and_text_column(self):
        self.assertEqual(self.source.hosts, frozenset({'data.example.com'}))
        for bad in ({'text_column': 'text'}, {'url': DATASET_URL}, {'url': 'data.csv', 'text_column': 'text'}):
            with self.subTest(bad=bad), self.assertRaises(SourceConfigError):
                parse_source({**DATASET_SOURCE, 'datasets': [bad]})

    def test_rows_keep_source_label_and_row_ids(self):
        rows = list(parse_dataset_rows(DATASET_CSV, self.source, self.source.datasets[0], 'v0'))
        self.assertEqual(len(rows), 5)
        self.assertIsNone(rows[2])  # 空白內文
        first, second = rows[0], rows[1]
        self.assertEqual(first.source_item_id, '/datasets/demo/raw/abc123/data.csv#row-1')
        self.assertEqual(first.source_url, f'{DATASET_URL}#row-1')
        self.assertEqual(first.label, '開心語調')
        self.assertEqual(second.text, '明天要上台報告，有點擔心,怕會忘詞')
        self.assertEqual(rows[4].text, '有事寄信到 [EMAIL]')

    def test_collect_writes_dedupes_and_reruns_safely(self):
        routes = {DATASET_URL: FakeResponse(DATASET_URL, text=DATASET_CSV)}
        stats, failed_files = self.run_collect(routes)
        self.assertEqual((stats, failed_files), (CollectStats(added=3, duplicate=1, failed=1), 0))
        records = read_records(self.output)
        self.assertEqual([r['label'] for r in records], ['開心語調', '關切語調', '平淡語氣'])
        self.assertTrue(all(r['usage_basis'] == '測試用合成資料' for r in records))

        stats, _ = self.run_collect(routes, history=[])
        self.assertEqual(stats, CollectStats(skipped=3, duplicate=1, failed=1))
        self.assertEqual(len(read_records(self.output)), 3)

    def test_limit_leaves_rest_for_next_run(self):
        routes = {DATASET_URL: FakeResponse(DATASET_URL, text=DATASET_CSV)}
        self.assertEqual(self.run_collect(routes, limit=1)[0].added, 1)
        self.assertEqual(self.run_collect(routes, limit=1)[0].added, 1)
        self.assertEqual(len(read_records(self.output)), 2)

    def test_missing_column_or_unreachable_file_counts_as_failed_file(self):
        routes = {DATASET_URL: FakeResponse(DATASET_URL, text='content,mood\n你好,開心\n')}
        with self.assertLogs('crawler', level='WARNING'):
            self.assertEqual(self.run_collect(routes), (CollectStats(), 1))
        with self.assertLogs('crawler', level='WARNING'):
            self.assertEqual(self.run_collect({}), (CollectStats(), 1))

    def test_project_sources_file_is_valid(self):
        sources = load_sources(Path(__file__).resolve().parents[1] / 'crawler' / 'sources.json')
        self.assertEqual(list(sources), ['chinese-medd'])
        dataset = sources['chinese-medd'].datasets[0]
        self.assertRegex(dataset.url, r'/raw/[0-9a-f]{40}/data\.csv$')  # 固定版本


class CliTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = Path(self.tmp.name)

    def write_sources(self, sources):
        path = self.dir / 'sources.json'
        path.write_text(json.dumps(sources, ensure_ascii=False), encoding='utf-8')
        return path

    def test_cli_requires_sources(self):
        with contextlib.redirect_stderr(io.StringIO()) as err, self.assertRaises(SystemExit):
            main([])
        self.assertIn('--sources', err.getvalue())

    def test_cli_rejects_source_without_usage_basis(self):
        path = self.write_sources([{**SOURCE_CONFIG, 'usage_basis': ''}])
        with contextlib.redirect_stderr(io.StringIO()) as err, self.assertRaises(SystemExit):
            main(['--sources', str(path), '--dataset-version', 'v0'])
        self.assertIn('usage_basis', err.getvalue())

    def test_cli_requires_data_repo_when_output_is_not_given(self):
        path = self.write_sources([SOURCE_CONFIG])
        missing = self.dir / 'WebFinalProject_TrainingData'
        with (
            mock.patch('crawler.__main__.DATA_REPO', missing),
            contextlib.redirect_stderr(io.StringIO()) as err,
            self.assertRaises(SystemExit),
        ):
            main(['--sources', str(path), '--dataset-version', 'v0'])
        self.assertIn('WebFinalProject_TrainingData', err.getvalue())
        self.assertFalse(missing.exists())

    def run_default_output(self, data_repo, urls, routes, *args):
        path = self.write_sources([{**SOURCE_CONFIG, 'urls': urls}])
        fake = make_fetcher(routes, min_interval=0)[0]
        with (
            mock.patch('crawler.__main__.DATA_REPO', data_repo),
            mock.patch('crawler.__main__.Fetcher', lambda **_: fake),
            contextlib.redirect_stdout(io.StringIO()) as out,
        ):
            code = main(['--sources', str(path), *args])
        return code, out.getvalue()

    def test_cli_writes_each_source_batch_under_data_repo_raw(self):
        # 依資料 repo 規定：raw/<來源>/<批次>.jsonl
        data_repo = self.dir / 'WebFinalProject_TrainingData'
        data_repo.mkdir()
        routes = {URL: FakeResponse(URL, text=ENTRY_HTML)}
        code, _ = self.run_default_output(data_repo, [URL], routes, '--batch', '2026-12-10')
        self.assertEqual(code, 0)
        records = read_records(data_repo / 'raw' / 'synthetic-diary' / '2026-12-10.jsonl')
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]['dataset_version'], '2026-12-10')

    def test_cli_new_batch_skips_entries_from_earlier_batches(self):
        data_repo = self.dir / 'WebFinalProject_TrainingData'
        data_repo.mkdir()
        routes = {URL: FakeResponse(URL, text=ENTRY_HTML), URL2: FakeResponse(URL2, text=SECOND_ENTRY_HTML)}
        self.run_default_output(data_repo, [URL], routes, '--batch', 'b1')
        _, out = self.run_default_output(data_repo, [URL, URL2], routes, '--batch', 'b2')
        self.assertIn('新增 1 則，已蒐集過略過 1 則', out)
        records = read_records(data_repo / 'raw' / 'synthetic-diary' / 'b2.jsonl')
        self.assertEqual([r['source_item_id'] for r in records], ['/entries/2'])

    def test_cli_rejects_unsafe_batch_name(self):
        path = self.write_sources([SOURCE_CONFIG])
        with contextlib.redirect_stderr(io.StringIO()) as err, self.assertRaises(SystemExit):
            main(['--sources', str(path), '--batch', '../escape'])
        self.assertIn('--batch', err.getvalue())

    def test_cli_collects_and_reports_broken_feed(self):
        feed = f'{BASE}/feed.xml'
        path = self.write_sources([{**SOURCE_CONFIG, 'feeds': [feed]}])
        routes = {feed: FakeResponse(feed, text='<rss><broken'), URL: FakeResponse(URL, text=ENTRY_HTML)}
        output = self.dir / 'out.jsonl'
        fake = make_fetcher(routes, min_interval=0)[0]
        with (
            mock.patch('crawler.__main__.Fetcher', lambda **_: fake),
            contextlib.redirect_stdout(io.StringIO()) as out,
            self.assertLogs('crawler', level='WARNING'),
        ):
            code = main(['--sources', str(path), '--dataset-version', 'v0', '-o', str(output)])
        self.assertEqual(code, 0)
        self.assertIn('新增 1 則', out.getvalue())
        self.assertEqual(len(read_records(output)), 1)


if __name__ == '__main__':
    unittest.main()
