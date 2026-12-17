"""從 HTML 取出日記內文段落。"""

from bs4 import BeautifulSoup, Comment, Declaration, Doctype, NavigableString, ProcessingInstruction


# 不屬於日記內文的區塊（留言區、導覽列等常含其他人的資訊）
NOISE_TAGS = ['script', 'style', 'noscript', 'nav', 'header', 'footer', 'aside', 'form', 'template']
NOISE_CLASSES = ('comment', 'comments', 'share', 'related')
# 區塊元素：每個區塊自己的文字成為一段，內文放在 <div> 等非 <p> 標籤時也抓得到
BLOCK_TAGS = frozenset(
    {
        'address',
        'article',
        'blockquote',
        'dd',
        'div',
        'dl',
        'dt',
        'figcaption',
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'li',
        'main',
        'ol',
        'p',
        'pre',
        'section',
        'table',
        'td',
        'th',
        'tr',
        'ul',
    }
)
NON_TEXT_STRINGS = (Comment, Declaration, Doctype, ProcessingInstruction)
MIN_PARAGRAPH_LENGTH = 2


def _is_noise(tag) -> bool:
    classes = tag.get('class') or []
    return any(name.lower() in NOISE_CLASSES for name in classes) or tag.get('id', '').lower() in NOISE_CLASSES


def _paragraphs(container) -> list[str]:
    """依照文件順序，把文字依最近的區塊元素分段；<br> 也會分段。"""
    groups: list[list] = []  # [所屬區塊, 文字片段, 是否全部是連結文字]
    owner = None
    for node in container.descendants:
        if getattr(node, 'name', None) == 'br':
            owner = None  # 下一段文字另起一段
            continue
        if not isinstance(node, NavigableString) or isinstance(node, NON_TEXT_STRINGS):
            continue
        block = node.find_parent(BLOCK_TAGS) or container
        if not node.strip():
            # 行內標籤之間的空白要保留，例如 <b>Born:</b> <span>1879</span>
            if groups and block is owner:
                groups[-1][1].append(' ')
            continue
        in_link = node.find_parent('a') is not None
        if groups and block is owner:
            groups[-1][1].append(str(node))
            groups[-1][2] = groups[-1][2] and in_link
        else:
            groups.append([block, [str(node)], in_link])
            owner = block
    texts = [' '.join(''.join(pieces).split()) for _, pieces, link_only in groups if not link_only]
    return [text for text in texts if len(text) >= MIN_PARAGRAPH_LENGTH]


def extract_paragraphs(html: str) -> list[str]:
    """回傳日記內文段落；找不到內文時回傳空清單。

    只由連結組成的段落（例如「Login」、選單）視為導覽，不列入內文。
    """
    soup = BeautifulSoup(html, 'html.parser')
    for tag in soup(NOISE_TAGS):
        tag.decompose()
    for tag in soup.find_all(_is_noise):
        tag.decompose()

    # 優先使用 <article> 或 <main>，沒有的話退回整個 <body>
    container = soup.find('article') or soup.find('main') or soup.body or soup
    return _paragraphs(container)
