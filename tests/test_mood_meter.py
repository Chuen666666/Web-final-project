import numpy as np
import pytest

from inference.mood_meter import KEYWORD_MARGIN, classify_context, classify_mood, select_semantic_label


@pytest.mark.parametrize(
    ('valence', 'arousal', 'expected'),
    [
        (-1.5, 1.0, '憤怒'),
        (-0.5, 1.0, '焦慮'),
        (0.5, 1.0, '驚喜'),
        (1.5, 1.0, '興奮'),
        (-1.5, 0.3, '煩躁'),
        (-0.5, 0.3, '緊張'),
        (0.5, 0.3, '愉快'),
        (1.5, 0.3, '開心'),
        (-1.5, -0.2, '悲傷'),
        (-0.5, -0.2, '失落'),
        (0.5, -0.2, '平靜'),
        (1.5, -0.2, '滿足'),
        (-1.5, -1.0, '沮喪'),
        (-0.5, -1.0, '疲倦'),
        (0.5, -1.0, '放鬆'),
        (1.5, -1.0, '安心'),
    ],
)
def test_mood_classification(valence, arousal, expected):
    result = classify_mood(valence, arousal)

    assert result['emotion'] == expected


@pytest.mark.parametrize(('valence', 'arousal'), [(0.0, 0.0), (0.1, 0.1), (-0.1, -0.1), (0.25, 0.0), (0.0, -0.25)])
def test_neutral(valence, arousal):
    result = classify_mood(valence, arousal)

    assert result['emotion'] == '中性'
    assert result['row'] is None
    assert result['column'] is None


@pytest.mark.parametrize(
    ('valence', 'arousal', 'expected'),
    [
        (-2.0, 2.0, '憤怒'),
        (2.0, 2.0, '興奮'),
        (-2.0, -2.0, '沮喪'),
        (2.0, -2.0, '安心'),
        (-0.8, 0.5, '焦慮'),
        (0.8, 0.5, '興奮'),
        (0.8, -0.4, '滿足'),
        (0.0, 1.0, '驚喜'),
        (1.0, 0.0, '開心'),
    ],
)
def test_boundaries(valence, arousal, expected):
    result = classify_mood(valence, arousal)

    assert result['emotion'] == expected


@pytest.mark.parametrize(
    ('valence', 'arousal'), [(2.1, 0.0), (-2.1, 0.0), (0.0, 2.1), (0.0, -2.1), (float('nan'), 0.0), (0.0, float('inf'))]
)
def test_invalid_coordinates(valence, arousal):
    with pytest.raises(ValueError):
        classify_mood(valence, arousal)


@pytest.mark.parametrize(
    ('gap', 'text', 'expected'),
    [
        (0.059, '我很開心', 7),
        (0.060, '我很開心', 7),
        (0.061, '我很開心', 6),
        (0.059, '我並不開心', 6),
        (0.059, '我很愉快，也很開心', 6),
        (0.059, '沒有關鍵詞', 6),
    ],
)
def test_keyword_assist_only_for_close_same_polarity_candidates(gap, text, expected):
    assert KEYWORD_MARGIN == 0.06
    scores = np.full(17, -1.0)
    scores[6], scores[7] = gap, 0
    scores[0] = 0.9
    assert select_semantic_label(scores, True, text) == expected
    assert select_semantic_label(scores, False, text) == 0


def test_semantic_scores_reject_nonfinite_values():
    with pytest.raises(ValueError, match='similarity'):
        select_semantic_label(np.full(17, np.nan), True, '今天散步。')


@pytest.mark.parametrize(('label', 'name'), [(0, '憤怒'), (12, '沮喪'), (15, '安心'), (16, '中性')])
def test_context_head(label, name):
    weights = np.zeros((4, 17))
    weights[0, label] = 2
    weights[2, 3] = 1
    result = classify_context(np.array([[3.0, 1.0], [999.0, 1.0]]), np.ones((2, 2)), weights)
    assert result['emotion'] == name
    assert (result['row'], result['column']) == (divmod(label, 4) if label != 16 else (None, None))


def test_context_head_rejects_invalid_scores():
    with pytest.raises(ValueError, match='context scores'):
        classify_context(np.ones((1, 2)), np.zeros((1, 2)), np.full((2, 17), np.nan))
