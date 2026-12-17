"""整理文字並遮蔽明顯的聯絡資訊，降低語料中的個人資料。

這裡只處理有固定格式的資訊（電子郵件、電話、網址）。姓名、地點等需要語意判斷，
留給前處理階段處理。
"""

import re


EMAIL = re.compile(r'[\w.+-]+@[\w-]+(?:\.[\w-]+)+')
# 只比對網址允許的 ASCII 字元，避免吃掉後面的中文標點
URL = re.compile(r"(?:https?://|www\.)[A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]+")
# 國際格式（+886 ...）、台灣手機（09xx-xxx-xxx）、市話（(02) xxxx-xxxx）
PHONE = re.compile(
    r'(?<![\d+])(?:'
    r'\+\d{1,3}[\s-]?\d{1,4}(?:[\s-]?\d{2,4}){2,3}'
    r'|09\d{2}[\s-]?\d{3}[\s-]?\d{3}'
    r'|\(?0\d{1,2}\)?[\s-]?\d{3,4}[\s-]?\d{4}'
    r')(?!\d)'
)
SPACES = re.compile(r'[ \t　\xa0]+')
BLANK_LINES = re.compile(r'\n{2,}')


def mask_personal_info(text: str) -> str:
    text = EMAIL.sub('[EMAIL]', text)
    text = URL.sub('[URL]', text)
    return PHONE.sub('[PHONE]', text)


def normalize_text(paragraphs: list[str]) -> str:
    """合併段落、整理空白，並遮蔽聯絡資訊。"""
    lines = [SPACES.sub(' ', paragraph).strip() for paragraph in paragraphs]
    text = '\n'.join(line for line in lines if line)
    return BLANK_LINES.sub('\n', mask_personal_info(text))
