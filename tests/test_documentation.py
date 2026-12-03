import re
import unittest
from pathlib import Path
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parents[1]
FENCED_CODE = re.compile(r'^([\x60]{3,}|~{3,})[^\n]*\n.*?^\1[ \t]*$', re.MULTILINE | re.DOTALL)
INLINE_LINK = re.compile(r'\[[^\]\n]*\]\(\s*(<[^>\n]+>|[^()\s]+)')


class DocumentationTests(unittest.TestCase):
    def test_relative_markdown_links_resolve(self):
        sources = [ROOT / 'README.md', ROOT / 'AGENTS.md', *sorted((ROOT / 'docs').glob('*.md'))]

        for source in sources:
            content = FENCED_CODE.sub('', source.read_text(encoding='utf-8'))
            for link in INLINE_LINK.findall(content):
                url = urlsplit(link.strip('<>'))
                if url.scheme or url.netloc or not url.path or url.path.startswith('/'):
                    continue

                with self.subTest(source=source.relative_to(ROOT), link=link):
                    self.assertTrue((source.parent / unquote(url.path)).resolve().exists())
