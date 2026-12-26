import json
from pathlib import Path


DATA_ROOT = (
    Path(__file__).resolve().parents[2]
    / 'WebFinalProject_TrainingData'
)

DATA_PATH_V001 = (
    DATA_ROOT
    / 'processed'
    / 'v001'
    / 'diaries.jsonl'
)

DATA_PATH_V002 = (
    DATA_ROOT
    / 'processed'
    / 'v002'
    / 'diaries.jsonl'
)

# 保留舊程式相容性
DATA_PATH = DATA_PATH_V001


def load_dataset(path: Path = DATA_PATH) -> list[dict]:
    records = []

    with path.open('r', encoding='utf-8-sig') as file:
        for line in file:
            if not line.strip():
                continue

            record = json.loads(line)
            records.append(record)

    return records
