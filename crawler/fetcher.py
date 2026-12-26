"""遵守 robots.txt、限制請求頻率並自動重試的 HTTP 下載器。"""

import time
from collections.abc import Callable
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

import requests


DEFAULT_USER_AGENT = 'WebFinalProjectCrawler/0.1 (course project)'
RETRY_STATUS = {429, 500, 502, 503, 504}


class CrawlError(Exception):
    """無法取得網頁時拋出。"""


class DisallowedByRobotsError(CrawlError):
    """robots.txt 不允許爬取此網址。"""


class Fetcher:
    """依網站分別快取 robots.txt，並在同一網站的請求之間保持最小間隔。

    session、sleep、clock 可替換，方便測試時不連網、不真的等待。
    """

    def __init__(
        self,
        *,
        user_agent: str = DEFAULT_USER_AGENT,
        min_interval: float = 1.0,
        max_retries: int = 3,
        backoff: float = 1.0,
        timeout: float = 15.0,
        session: requests.Session | None = None,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.user_agent = user_agent
        self.min_interval = min_interval
        self.max_retries = max_retries
        self.backoff = backoff
        self.timeout = timeout
        self.session = session or requests.Session()
        self.session.headers['User-Agent'] = user_agent
        self._sleep = sleep
        self._clock = clock
        self._robots: dict[str, RobotFileParser] = {}
        self._last_request: dict[str, float] = {}

    def fetch(self, url: str) -> requests.Response:
        """下載網頁。被 robots.txt 禁止或重試後仍失敗時拋出 CrawlError。"""
        if not self.allowed(url):
            raise DisallowedByRobotsError(f'robots.txt 不允許爬取：{url}')

        last_error: str = ''
        for attempt in range(self.max_retries + 1):
            if attempt:
                self._sleep(self._retry_delay(attempt, last_error))
            try:
                resp = self._get(url)
            except requests.RequestException as exc:
                last_error = str(exc)
                continue
            if resp.status_code in RETRY_STATUS:
                last_error = resp.headers.get('Retry-After', '')
                continue
            if resp.status_code >= 400:
                raise CrawlError(f'HTTP {resp.status_code}：{url}')
            resp.encoding = resp.apparent_encoding or resp.encoding
            return resp
        raise CrawlError(f'重試 {self.max_retries} 次後仍失敗：{url}')

    def allowed(self, url: str) -> bool:
        parts = urlsplit(url)
        origin = f'{parts.scheme}://{parts.netloc}'
        if origin not in self._robots:
            self._robots[origin] = self._load_robots(origin)
        return self._robots[origin].can_fetch(self.user_agent, url)

    def _load_robots(self, origin: str) -> RobotFileParser:
        parser = RobotFileParser(f'{origin}/robots.txt')
        try:
            resp = self._get(parser.url)
        except requests.RequestException:
            # 無法確認規則時保守處理：不爬
            parser.disallow_all = True
            return parser
        if resp.status_code == 200:
            parser.parse(resp.text.splitlines())
        elif resp.status_code in (401, 403) or resp.status_code >= 500:
            parser.disallow_all = True
        else:
            # 沒有 robots.txt（例如 404）代表沒有限制
            parser.allow_all = True
        return parser

    def _get(self, url: str) -> requests.Response:
        host = urlsplit(url).netloc
        last = self._last_request.get(host)
        if last is not None:
            wait = self.min_interval - (self._clock() - last)
            if wait > 0:
                self._sleep(wait)
        try:
            return self.session.get(url, timeout=self.timeout)
        finally:
            self._last_request[host] = self._clock()

    def _retry_delay(self, attempt: int, retry_after: str) -> float:
        if retry_after.isdigit():
            return float(retry_after)
        return self.backoff * 2 ** (attempt - 1)
