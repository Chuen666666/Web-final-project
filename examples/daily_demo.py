from inference.analyzer import DiaryAnalyzer
from inference.checkpoint import load_model


DEMO_ENTRIES = [
    {'entry_date': '2026-12-05', 'body': '今天上台報告，手一直發抖。輪到我之前，腦袋一片空白。'},
    {'entry_date': '2026-12-05', 'body': '我終於考上了！真的太開心了！'},
    {'entry_date': '2026-12-05', 'body': '晚上和朋友一起慶祝，我笑得停不下來。'},
    {'entry_date': '2026-12-06', 'body': '今天坐在窗邊喝茶，感覺很放鬆。'},
]


def main():
    analyzer = DiaryAnalyzer(load_model())
    for day in analyzer.analyze_daily_emotions(DEMO_ENTRIES):
        print(f'{day["entry_date"]}  {day["entry_count"]} 篇  主要情緒  {day["emotion_name"]}')
        for name, score in sorted(day['emotion_scores'].items(), key=lambda item: item[1], reverse=True):
            print(f'  {name}  {score:.2%}')


if __name__ == '__main__':
    main()
