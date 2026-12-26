import pytest

from inference.mood_meter import classify_mood


@pytest.mark.parametrize(
    ('valence', 'arousal', 'expected'),
    [
        # 高激動
        (-1.5, 1.0, '憤怒'),
        (-0.5, 1.0, '焦慮'),
        (0.5, 1.0, '驚喜'),
        (1.5, 1.0, '興奮'),

        # 較激動
        (-1.5, 0.3, '煩躁'),
        (-0.5, 0.3, '緊張'),
        (0.5, 0.3, '愉快'),
        (1.5, 0.3, '開心'),

        # 較平靜
        (-1.5, -0.2, '悲傷'),
        (-0.5, -0.2, '失落'),
        (0.5, -0.2, '平靜'),
        (1.5, -0.2, '滿足'),

        # 低激動
        (-1.5, -1.0, '沮喪'),
        (-0.5, -1.0, '疲倦'),
        (0.5, -1.0, '放鬆'),
        (1.5, -1.0, '安心'),
    ]
)
def test_mood_classification(valence, arousal, expected):
    result = classify_mood(valence, arousal)

    assert result['emotion'] == expected


@pytest.mark.parametrize(
    ('valence', 'arousal'),
    [
        (0.0, 0.0),
        (0.1, 0.1),
        (-0.1, -0.1),
        (0.25, 0.0),
        (0.0, -0.25),
    ]
)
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
    ]
)
def test_boundaries(valence, arousal, expected):
    result = classify_mood(valence, arousal)

    assert result['emotion'] == expected


@pytest.mark.parametrize(
    ('valence', 'arousal'),
    [
        (2.1, 0.0),
        (-2.1, 0.0),
        (0.0, 2.1),
        (0.0, -2.1),
        (float('nan'), 0.0),
        (0.0, float('inf')),
    ]
)
def test_invalid_coordinates(valence, arousal):
    with pytest.raises(ValueError):
        classify_mood(valence, arousal)
