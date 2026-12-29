from inference.checkpoint import load_model, parse_model


DEMO_TEXTS = [
    '我終於考上了！真的太開心了！',
    '今天坐在窗邊喝茶，感覺很放鬆。',
    '我真的受夠了，氣死我了！',
    '最近什麼事情都提不起勁。',
    '今天下午三點去超市。',
]


def main():
    model = load_model(parse_model())
    print(f'Model: {model.model_version}')
    results = model.predict_batch(DEMO_TEXTS, batch_size=16)
    for text, result in zip(DEMO_TEXTS, results, strict=True):
        print(text)
        print(result)
        print(model.predict_emotion(text)['emotion_name'])
        print('-' * 50)


if __name__ == '__main__':
    main()
