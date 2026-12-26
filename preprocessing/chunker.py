import re


def count_tokens(text, tokenizer):
    tokens = tokenizer(text, add_special_tokens=True, truncation=False, verbose=False)

    return len(tokens['input_ids'])


def split_paragraphs(text: str) -> list[str]:
    paragraphs = text.splitlines()

    return [paragraph.strip() for paragraph in paragraphs if paragraph.strip()]


def split_sentences(text: str) -> list[str]:
    pattern = r'[^。！？!?；;]*[。！？!?；;]+[」』”’）)]*|[^。！？!?；;]+'

    return re.findall(pattern, text)


def split_long_sentence(text, tokenizer, max_length=256):
    special_tokens = tokenizer.num_special_tokens_to_add(pair=False)

    budget = max_length - special_tokens

    if budget < 1:
        raise ValueError('max_length is too small')

    chunks = []
    remaining = text

    while remaining:
        encoded = tokenizer(
            remaining, add_special_tokens=False, truncation=False, return_offsets_mapping=True, verbose=False
        )

        token_ids = encoded['input_ids']
        offsets = encoded['offset_mapping']

        if len(token_ids) <= budget:
            chunks.append(remaining)
            break

        # 第一個超出預算的 Token 在原文中的位置
        cut = max(1, offsets[budget][0])

        # 重新分詞，確認切分後符合長度限制
        while count_tokens(remaining[:cut], tokenizer) > max_length:
            if cut == 1:
                raise ValueError('Unable to split text')

            cut = max(1, cut // 2)

        chunks.append(remaining[:cut])
        remaining = remaining[cut:]

    return chunks


def normalize_text(text: str) -> str:
    # 統一換行格式
    text = text.replace('\r\n', '\n').replace('\r', '\n')

    # 合併連續換行及其周圍空白
    text = re.sub(r'[ \t]*\n[ \t\n]*', '\n', text)

    # 保留英文及數字之間的空格
    text = re.sub(r'(?<=[a-zA-Z0-9])\n(?=[a-zA-Z0-9])', ' ', text)

    # 移除剩餘換行
    return text.replace('\n', '').strip()


def chunk_article(text, tokenizer, max_length=256):
    # 新增：文字正規化
    text = normalize_text(text)

    if not text:
        return []

    if count_tokens(text, tokenizer) <= max_length:
        return [text]

    sentences = split_sentences(text)

    chunks = []
    current = ''

    for sentence in sentences:
        parts = split_long_sentence(sentence, tokenizer, max_length)

        for part in parts:
            candidate = current + part

            if count_tokens(candidate, tokenizer) <= max_length:
                current = candidate
            else:
                if current:
                    chunks.append(current)

                current = part

    if current:
        chunks.append(current)

    return chunks
