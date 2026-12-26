from inference.model import VADModel


def main():
    model = VADModel()

    texts = [
        '我終於考上了！真的太開心了！',
        '今天坐在窗邊喝茶，感覺很放鬆。',
        '我真的受夠了，氣死我了！',
        '最近什麼事情都提不起勁。',
        '今天下午三點去超市。',
    ]

    results = model.predict_batch(texts, batch_size=16)

    for text, result in zip(texts, results, strict=True):
        print(text)
        print(result)
        print('-' * 50)


if __name__ == '__main__':
    main()
