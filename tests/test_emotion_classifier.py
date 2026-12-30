import numpy as np
import pytest

from inference.emotion_classifier import classify_context


@pytest.mark.parametrize(('label', 'name'), [(0, '憤怒'), (12, '沮喪'), (15, '安心'), (16, '中性')])
def test_context_head(label, name):
    weights = np.zeros((4, 17))
    weights[0, label] = 2
    weights[2, 3] = 1
    result = classify_context(np.array([[3.0, 1.0], [999.0, 1.0]]), np.ones((2, 2)), weights)
    assert result['emotion_name'] == name
    scores = result['emotion_scores']
    assert len(scores) == 17
    assert sum(scores.values()) == pytest.approx(1.0)
    assert scores[name] == pytest.approx(np.exp(2) / (np.exp(2) + np.exp(1) + 15))
    assert max(scores, key=scores.get) == name
    assert result['emotion_id'] == ('neutral' if label == 16 else f'vad-{label // 4}-{label % 4}')


def test_context_softmax_is_stable_for_large_logits():
    weights = np.full((1, 17), 10_000.0)
    weights[0, 16] += 1
    result = classify_context(np.ones((1, 1)), np.zeros((1, 1)), weights)
    assert result['emotion_scores']['中性'] == pytest.approx(np.e / (16 + np.e))


def test_context_head_rejects_invalid_scores():
    with pytest.raises(ValueError, match='context scores'):
        classify_context(np.ones((1, 2)), np.zeros((1, 2)), np.full((2, 17), np.nan))
