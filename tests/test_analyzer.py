import os

import pytest

from inference import checkpoint
from inference.analyzer import DiaryAnalyzer


class CharacterTokenizer:
    def num_special_tokens_to_add(self, pair=False):
        return 3 if pair else 2

    def __call__(self, text, *, add_special_tokens, **kwargs):
        ids = list(map(ord, text))
        result = {'input_ids': [101, *ids, 102] if add_special_tokens else ids}
        if kwargs.get('return_offsets_mapping'):
            result['offset_mapping'] = [(i, i + 1) for i in range(len(text))]
        return result


class OfflineModel:
    tokenizer = CharacterTokenizer()
    max_length = 256

    def predict_batch(self, texts, batch_size=16):
        assert batch_size > 0
        return [
            {'valence': len(text) / 256, 'arousal': i / len(texts), 'dominance': 1 / len(text)}
            for i, text in enumerate(texts)
        ]


@pytest.fixture(scope='module')
def analyzer():
    if os.getenv('RUN_VAD_MODEL') == '1':
        return DiaryAnalyzer(checkpoint.load_model())
    return DiaryAnalyzer(OfflineModel())


def test_formatting_robustness(analyzer):
    texts = [
        '今天很開心。明天要考試。晚上吃大餐。',
        '今天很開心。\n明天要考試。\n晚上吃大餐。',
        '今天很開心。\n\n明天要考試。\n\n晚上吃大餐。',
        '今天很\n開心。明天要考\n試。晚上吃大餐。',
    ]

    results = [analyzer.analyze(text, article_id=str(i)) for i, text in enumerate(texts)]

    baseline = results[0]

    for result in results[1:]:
        assert result['normalized_text'] == baseline['normalized_text']

        assert result['chunk_count'] == baseline['chunk_count']

        article = result['aggregation']['article']
        baseline_article = baseline['aggregation']['article']

        for key in ('valence', 'arousal', 'dominance'):
            assert article[key] == pytest.approx(baseline_article[key], abs=1e-5)

        assert article['calibrated'] == pytest.approx(baseline_article['calibrated'], abs=1e-5)


def test_long_sentence(analyzer):
    text = '我今天真的覺得非常疲倦' * 100

    result = analyzer.analyze(text, article_id='long_001')

    assert result['chunk_count'] > 1

    for chunk in result['chunks']:
        assert chunk['token_count'] <= 256

    restored = ''.join(chunk['text'] for chunk in result['chunks'])

    assert restored == text

    chunks = result['chunks']
    total = sum(c['content_token_count'] for c in chunks)

    for key in ('valence', 'arousal', 'dominance'):
        expected = sum(c[key] * c['content_token_count'] for c in chunks) / total

        assert result['aggregation']['article'][key] == pytest.approx(expected, abs=1e-5)


def test_empty_text(analyzer):
    with pytest.raises(ValueError):
        analyzer.analyze('   \n\n  ', article_id='empty_001')


def test_model_selection():
    assert checkpoint.parse_model([]) == 'finetuned'
    assert checkpoint.parse_model(['--model', 'base']) == 'base'
    assert checkpoint.parse_model(['--model', 'finetuned']) == 'finetuned'
    with pytest.raises(SystemExit):
        checkpoint.parse_model(['--model', 'unknown'])


class FineTunedStub(OfflineModel):
    is_finetuned = True
    model_version = 'synthetic-5e-6'
    device = 'cpu'

    def classify_finetuned_article(self, text, calibrated):
        assert text == '今天收到好消息。很開心！'
        assert set(calibrated) == {'valence', 'arousal'}
        return {'emotion': '開心', 'row': 1, 'column': 3}


def test_classifier_without_context_head_only_applies_to_article():
    result = DiaryAnalyzer(FineTunedStub()).analyze('今天收到好消息。很開心！', 'synthetic')
    aggregation = result['aggregation']
    assert aggregation['article']['mood']['emotion'] == '開心'
    assert len(aggregation['paragraphs']) == 2
    assert all(p['mood']['emotion'] != '開心' for p in aggregation['paragraphs'])


class ContextModel(OfflineModel):
    is_finetuned = True
    context_weights = object()

    def __init__(self):
        self.inputs = []

    def classify_finetuned_article(self, text, calibrated):
        assert set(calibrated) == {'valence', 'arousal'}
        self.inputs.append(text)
        if text.endswith('！') and '。' in text:
            return {'emotion': '安心', 'row': 3, 'column': 3}
        return {'emotion': '焦慮', 'row': 0, 'column': 1}


def test_contextual_segments_use_normalized_sentences_and_independent_diary():
    model = ContextModel()
    text = '  明天要\r\n考試。\n\n準備好了！  '
    analyzer = DiaryAnalyzer(model)
    result = analyzer.analyze(text, 'sample')
    assert result['paragraph_count'] == 2
    assert model.inputs == ['明天要考試。準備好了！', '明天要考試。', '準備好了！']
    segments = result['aggregation']['paragraphs']
    assert [p['text'] for p in segments] == model.inputs[1:]
    assert result['distribution'] == {'焦慮': {'count': 2, 'ratio': 1.0}}
    assert [p['emotion'] for p in result['trajectory']] == ['焦慮', '焦慮']
    assert result['aggregation']['article']['mood']['emotion'] == '安心'

    baseline = analyzer.analyze(text, 'baseline', contextual_segments=False)
    assert result['aggregation']['article'] == baseline['aggregation']['article']
    for segment, original in zip(segments, baseline['aggregation']['paragraphs'], strict=True):
        assert segment['calibrated'] == original['calibrated']


def test_contextual_long_segment_is_classified_once():
    model = ContextModel()
    text = '我在等明天的考試結果' * 60
    result = DiaryAnalyzer(model).analyze(text, 'long', contextual_segments=True)
    assert result['chunk_count'] > 1
    assert model.inputs == [text]
    segment = result['aggregation']['paragraphs'][0]
    assert segment['mood'] == result['aggregation']['article']['mood']
    assert segment['calibrated'] == result['aggregation']['article']['calibrated']


def test_contextual_segments_and_full_diary(analyzer):
    text = '早上考試時我一直發抖。\n晚上終於可以休息了！'
    result = analyzer.analyze(text, 'diary', contextual_segments=True)
    assert len(result['trajectory']) == 2
    baseline = analyzer.analyze(text, 'whole')['aggregation']
    assert result['aggregation']['article'] == baseline['article']
    for segment, original in zip(result['aggregation']['paragraphs'], baseline['paragraphs'], strict=True):
        assert segment['calibrated'] == original['calibrated']
        if getattr(analyzer.model, 'is_finetuned', False):
            single = analyzer.analyze(segment['text'], 'single')
            assert segment['mood'] == single['aggregation']['article']['mood']
        else:
            assert segment['mood'] == original['mood']


def test_label_only_diary_bypasses_vad_and_classifies_whole_text(analyzer, monkeypatch):
    def unexpected_vad(*_args, **_kwargs):
        pytest.fail('Label-only inference called VAD')

    model = analyzer.model
    monkeypatch.setattr(model, 'predict_batch', unexpected_vad)
    if not getattr(model, 'is_finetuned', False):

        def predict(text):
            return {'emotion_name': '安心' if '。' in text and '！' in text else '焦慮'}

        monkeypatch.setattr(model, 'predict_emotion', predict, raising=False)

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
    predict = getattr(analyzer.model, 'predict_emotion', None)

    def record(sentence):
        calls.append(sentence)
        return predict(sentence) if predict else {'emotion_name': '驚喜'}

    monkeypatch.setattr(analyzer.model, 'predict_emotion', record, raising=False)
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

    monkeypatch.setattr(model, 'predict_emotion', predict, raising=False)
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
    from inference.emotion_statistics import average_emotions
    from inference.emotion_classifier import EMOTION_NAMES

    scores = dict.fromkeys(reversed(EMOTION_NAMES), 0.0)
    scores.update(開心=0.5, 中性=0.5)
    assert average_emotions([{'emotion_scores': scores}])['emotion_name'] == '開心'


def test_daily_requires_v2_and_valid_dates():
    with pytest.raises(ValueError, match='V2'):
        DiaryAnalyzer(OfflineModel()).analyze_daily_emotions([{'entry_date': '2026-12-01', 'body': '合成日記'}])
    daily = DiaryAnalyzer(ContextModel()).analyze_daily_emotions
    assert daily([]) == []
    for invalid in (None, '2026-02-30', '20261203'):
        with pytest.raises(ValueError):
            daily([{'entry_date': invalid, 'body': '合成日記'}])
