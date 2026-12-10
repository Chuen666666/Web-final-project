"""從 HTML 取出日記內文段落。"""

from bs4 import BeautifulSoup


# 不屬於日記內文的區塊（留言區、導覽列等常含其他人的資訊）
NOISE_TAGS = ['script', 'style', 'noscript', 'nav', 'header', 'footer', 'aside', 'form']
NOISE_CLASSES = ('comment', 'comments', 'share', 'related')
CONTENT_TAGS = ['p', 'h2', 'h3', 'li', 'blockquote']
MIN_PARAGRAPH_LENGTH = 2


def _is_noise(tag) -> bool:
    classes = tag.get('class') or []
    return any(name.lower() in NOISE_CLASSES for name in classes) or tag.get('id', '').lower() in NOISE_CLASSES


def extract_paragraphs(html: str) -> list[str]:
    """回傳日記內文段落；找不到內文時回傳空清單。"""
    soup = BeautifulSoup(html, 'html.parser')
    for tag in soup(NOISE_TAGS):
        tag.decompose()
    for tag in soup.find_all(_is_noise):
        tag.decompose()

    # 優先使用 <article> 或 <main>，沒有的話退回整個 <body>
    container = soup.find('article') or soup.find('main') or soup.body or soup
    texts = [el.get_text(' ', strip=True) for el in container.find_all(CONTENT_TAGS)]
    return [text for text in texts if len(text) >= MIN_PARAGRAPH_LENGTH]
