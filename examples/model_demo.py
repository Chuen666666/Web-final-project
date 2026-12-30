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
    for text in DEMO_TEXTS:
        prediction = model.predict_emotion(text)
        print(f'{prediction["emotion_name"]}  {text}')
        if 'emotion_scores' in prediction:
            print('  '.join(f'{name} {score:.2%}' for name, score in prediction['emotion_scores'].items()))


if __name__ == '__main__':
    main()
