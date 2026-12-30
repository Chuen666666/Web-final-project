from inference.analyzer import DiaryAnalyzer
from inference.checkpoint import load_model, parse_model


def main():
    model = load_model(parse_model())
    print(f'Model: {model.model_version}')
    analyzer = DiaryAnalyzer(model)

    text = (
        '今天早上考試考得很差，心情非常低落。\n\n'
        '中午朋友請我吃飯，陪我聊了很多事情，'
        '讓我的心情逐漸好轉。\n\n'
        '晚上收到錄取通知，我真的非常開心！'
        '感覺之前的努力終於有了回報。'
    )

    result = analyzer.analyze_emotions(text)
    for paragraph in result['paragraphs']:
        print(f'第 {paragraph["paragraph_id"]} 段  {paragraph["emotion_name"]}  {paragraph["text"]}')

    print(f'全文情緒  {result["article"]["emotion_name"]}')


if __name__ == '__main__':
    main()
