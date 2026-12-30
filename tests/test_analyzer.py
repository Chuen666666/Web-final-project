import os

import pytest

from inference import checkpoint
from inference.analyzer import DiaryAnalyzer


class ContextModel:
    def predict_emotion(self, text):
        return {'emotion_name': '安心' if '。' in text and '！' in text else '焦慮'}


@pytest.fixture(scope='module')
def analyzer():
    if os.getenv('RUN_VAD_MODEL') == '1':
        return DiaryAnalyzer(checkpoint.load_model())
    return DiaryAnalyzer(ContextModel())


def test_model_selection():
    assert checkpoint.parse_model([]) == 'finetuned'
    assert checkpoint.parse_model(['--model', 'finetuned']) == 'finetuned'
    with pytest.raises(SystemExit):
        checkpoint.parse_model(['--model', 'base'])
    with pytest.raises(ValueError):
        checkpoint.load_model('base')


def test_normalization_preserves_predictions(analyzer):
    baseline = analyzer.analyze_emotions('今天很開心。明天要考試。晚上吃大餐。')
    for text in ('今天很開心。\n\n明天要考試。\n晚上吃大餐。', '今天很\n開心。明天要考\n試。晚上吃大餐。'):
        assert analyzer.analyze_emotions(text) == baseline


def test_diary_classifies_each_sentence_and_full_text(analyzer):
    model = analyzer.model
    text = '明天要\r\n考試。\n準備好了！'
    result = analyzer.analyze_emotions(text)
    assert result['article'] == model.predict_emotion('明天要考試。準備好了！')
    assert [p['text'] for p in result['paragraphs']] == ['明天要考試。', '準備好了！']
    for index, paragraph in enumerate(result['paragraphs'], start=1):
        expected = model.predict_emotion(paragraph['text'])
        assert paragraph == {'paragraph_id': index, 'text': paragraph['text'], **expected}
        assert 'valence' not in paragraph and 'arousal' not in paragraph
    with pytest.raises(ValueError):
        analyzer.analyze_emotions('  \n ')


def test_label_only_long_sentence_uses_one_prediction(analyzer, monkeypatch):
    text = '今天終於拿到期待已久的消息' * 30
    calls = []
    predict = analyzer.model.predict_emotion

    def record(sentence):
        calls.append(sentence)
        return predict(sentence)

    monkeypatch.setattr(analyzer.model, 'predict_emotion', record)
    result = analyzer.analyze_emotions(text)
    assert calls == [text]
    assert result['paragraphs'][0]['emotion_name'] == result['article']['emotion_name']


def test_daily_scores_use_one_full_prediction_per_entry(monkeypatch):
    from inference.emotion_classifier import EMOTION_NAMES

    model = ContextModel()
    calls = []
    entries = [
        {'entry_date': '2026-12-03', 'body': '今天下午出門。'},
        {'entry_date': '2026-12-01', 'body': '我在等電話。' * 60},
        {'entry_date': '2026-12-01', 'body': '終於來了！'},
        {'entry_date': '2026-12-01', 'body': '今天真的很好！'},
    ]

    def predict(text):
        calls.append(text)
        scores = dict.fromkeys(EMOTION_NAMES, 0.0)
        if text == '今天下午出門。':
            scores['中性'] = 1.0
        elif text.endswith('！'):
            scores.update(開心=0.51, 焦慮=0.49)
        else:
            scores.update(開心=0.03, 焦慮=0.97)
        return {'emotion_scores': scores}

    monkeypatch.setattr(model, 'predict_emotion', predict)
    first, second = DiaryAnalyzer(model).analyze_daily_emotions(entries)
    assert calls == [entry['body'] for entry in entries]
    assert first['entry_date'] == '2026-12-01'
    assert first['entry_count'] == 3
    assert first['emotion_name'] == '焦慮'
    assert first['emotion_id'] == 'vad-0-1'
    assert first['emotion_scores']['焦慮'] == pytest.approx(0.65)
    assert first['emotion_scores']['開心'] == pytest.approx(0.35)
    assert second['entry_date'] == '2026-12-03'
    assert second['entry_count'] == 1
    assert second['emotion_id'] == 'neutral'
    assert second['emotion_scores']['中性'] == 1.0


def test_daily_tie_uses_taxonomy_order():
    from inference.emotion_classifier import EMOTION_NAMES
    from inference.emotion_statistics import average_emotions

    scores = dict.fromkeys(reversed(EMOTION_NAMES), 0.0)
    scores.update(開心=0.5, 中性=0.5)
    assert average_emotions([{'emotion_scores': scores}])['emotion_name'] == '開心'


def test_daily_requires_valid_dates():
    daily = DiaryAnalyzer(ContextModel()).analyze_daily_emotions
    assert daily([]) == []
    for invalid in (None, '2026-02-30', '20261203'):
        with pytest.raises(ValueError):
            daily([{'entry_date': invalid, 'body': '合成日記'}])
