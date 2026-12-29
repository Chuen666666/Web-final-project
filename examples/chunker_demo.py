from inference.checkpoint import load_tokenizer, parse_model
from preprocessing.chunker import chunk_article


def main():
    name = parse_model()
    tokenizer = load_tokenizer(name)
    print(f'Tokenizer: {name}')

    text1 = '今天很開心。晚上吃了大餐。明天要考試。'

    text2 = '今天很開心。\n晚上吃了大餐。\n明天要考試。'

    text3 = '今天很開心。\n\n晚上吃了大餐。\n\n明天要考試。'

    text4 = '今天很\n開心。晚上吃\n了大餐。明天要考試。'

    texts = [text1, text2, text3, text4]

    for repeat in [1, 30]:
        results = []

        for i, text in enumerate(texts, start=1):
            chunks = chunk_article(text * repeat, tokenizer)

            results.append(chunks)

            print(f'Test {i}: {len(chunks)} chunks')

        assert all(result == results[0] for result in results)

        print('Formatting Robustness: PASSED')


if __name__ == '__main__':
    main()
