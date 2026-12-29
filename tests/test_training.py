import json

import pytest

from training.finetune_vad import check_splits, read_examples


def test_training_requires_vad_scores_and_checks_groups(tmp_path):
    source = tmp_path / 'train.jsonl'
    example = {'text': '今天很平靜。', 'valence': 3.8, 'arousal': 2.4, 'dominance': 3.2, 'group_key': 'writer-a'}
    source.write_text(json.dumps(example), encoding='utf-8')
    rows = read_examples(source)
    assert rows == [('今天很平靜。', (3.8, 2.4, 3.2), 'writer-a')]
    check_splits(rows, [('另外一段文字。', (3.5, 3.5, 3.5), 'writer-b')])
    with pytest.raises(ValueError, match='overlap'):
        check_splits(rows, [('另外一段文字。', (3.5, 3.5, 3.5), 'writer-a')])
    with pytest.raises(ValueError, match='overlap'):
        check_splits(rows, [('今天很平靜。', (3.5, 3.5, 3.5), None)])
    source.write_text(json.dumps({'text': example['text'], 'label': '平靜'}), encoding='utf-8')
    with pytest.raises(ValueError, match='three finite VAD scores'):
        read_examples(source)
