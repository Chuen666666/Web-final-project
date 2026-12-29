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


def test_finetuned_classifier_only_applies_to_article():
    result = DiaryAnalyzer(FineTunedStub()).analyze('今天收到好消息。很開心！', 'synthetic')
    aggregation = result['aggregation']
    assert aggregation['article']['mood']['emotion'] == '開心'
    assert len(aggregation['paragraphs']) == 2
    assert all(p['mood']['emotion'] != '開心' for p in aggregation['paragraphs'])
