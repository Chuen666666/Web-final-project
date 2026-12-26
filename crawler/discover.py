"""從 RSS / Atom、sitemap 或列表頁找出文章網址，供每日排程蒐集新文章。"""

import re
import xml.etree.ElementTree as ET
from urllib.parse import urldefrag, urljoin, urlsplit

from bs4 import BeautifulSoup

from .fetcher import CrawlError, Fetcher


def _local(tag: str) -> str:
    """去掉 XML 命名空間，例如 {http://www.w3.org/2005/Atom}link → link。"""
    return tag.rsplit('}', 1)[-1]


def _parse_xml(xml_text: str) -> ET.Element:
    try:
        return ET.fromstring(xml_text)
    except ET.ParseError as exc:
        raise CrawlError(f'XML 格式錯誤：{exc}') from exc


def parse_feed(xml_text: str) -> list[str]:
    """取出 RSS 的 <item><link> 或 Atom 的 <entry><link href>。"""
    root = _parse_xml(xml_text)
    urls: list[str] = []
    for el in root.iter():
        if _local(el.tag) not in ('item', 'entry'):
            continue
        for child in el:
            if _local(child.tag) != 'link':
                continue
            href = child.get('href') or (child.text or '').strip()
            if href and child.get('rel', 'alternate') == 'alternate':
                urls.append(href)
                break
    return urls


def parse_sitemap(xml_text: str) -> tuple[list[str], list[str]]:
    """回傳 (文章網址, 子 sitemap 網址)。"""
    root = _parse_xml(xml_text)
    locs = [(el.text or '').strip() for el in root.iter() if _local(el.tag) == 'loc']
    locs = [loc for loc in locs if loc]
    if _local(root.tag) == 'sitemapindex':
        return [], locs
    return locs, []


def parse_links(html: str, base_url: str, pattern: str | None = None) -> list[str]:
    """取出列表頁中同一網站的連結；有 pattern 時只保留符合正規表示式的網址。"""
    soup = BeautifulSoup(html, 'html.parser')
    host = urlsplit(base_url).netloc
    regex = re.compile(pattern) if pattern else None
    urls: list[str] = []
    for a in soup.find_all('a', href=True):
        url = urldefrag(urljoin(base_url, a['href'])).url
        parts = urlsplit(url)
        if parts.scheme not in ('http', 'https') or parts.netloc != host:
            continue
        if regex and not regex.search(url):
            continue
        urls.append(url)
    return urls


def unique(urls: list[str]) -> list[str]:
    return list(dict.fromkeys(urls))


def discover_feed(fetcher: Fetcher, feed_url: str) -> list[str]:
    return unique(parse_feed(fetcher.fetch(feed_url).text))


def discover_sitemap(fetcher: Fetcher, sitemap_url: str, max_sitemaps: int = 10) -> list[str]:
    """讀取 sitemap，遇到 sitemap index 時往下讀子 sitemap（最多 max_sitemaps 個）。"""
    queue, visited, urls = [sitemap_url], set(), []
    while queue and len(visited) < max_sitemaps:
        current = queue.pop(0)
        if current in visited:
            continue
        visited.add(current)
        pages, children = parse_sitemap(fetcher.fetch(current).text)
        urls += pages
        queue += children
    return unique(urls)


def discover_listing(fetcher: Fetcher, page_url: str, pattern: str | None = None) -> list[str]:
    resp = fetcher.fetch(page_url)
    return unique(parse_links(resp.text, resp.url, pattern))
