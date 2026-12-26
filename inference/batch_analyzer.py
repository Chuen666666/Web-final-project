import json
import time
from pathlib import Path

from inference.model import VADModel
from preprocessing.chunker import count_tokens
from preprocessing.dataset import DATA_PATH_V001, DATA_ROOT, load_dataset


def run_batch_inference(
    data_path: Path,
    output_dir: Path,
    batch_size: int = 64
):
    records = load_dataset(data_path)

    if not records:
        raise ValueError('Dataset is empty')

    output_path = output_dir / 'predictions.jsonl'

    if output_path.exists():
        raise FileExistsError(f'Output already exists: {output_path}')

    model = VADModel()

    texts = [record['text'] for record in records]

    print(f'Dataset: {data_path}')
    print(f'Device: {model.device}')
    print(f'Total Records: {len(records)}')
    print(f'Batch Size: {batch_size}')

    # 檢查 Token 長度
    token_counts = [
        count_tokens(text, model.tokenizer)
        for text in texts
    ]

    print(f'Max Tokens: {max(token_counts)}')
    print(f'Min Tokens: {min(token_counts)}')

    if max(token_counts) > model.max_length:
        raise ValueError('Input exceeds maximum token length')

    # Batch Inference
    start = time.perf_counter()

    predictions = model.predict_batch(
        texts,
        batch_size=batch_size
    )

    elapsed = time.perf_counter() - start

    # 合併原始標籤及推論結果
    results = []

    for record, prediction, tokens in zip(
        records, predictions, token_counts, strict=True
    ):
        results.append({
            'source_id': record['source_id'],
            'source_item_id': record['source_item_id'],
            'dataset_version': record['dataset_version'],
            'label': record['label'],
            'token_count': tokens,
            'valence': prediction['valence'],
            'arousal': prediction['arousal'],
            'dominance': prediction['dominance']
        })

    # 儲存推論結果
    output_dir.mkdir(parents=True, exist_ok=True)

    with output_path.open('x', encoding='utf-8') as file:
        for result in results:
            file.write(
                json.dumps(
                    result,
                    ensure_ascii=False,
                    allow_nan=False
                ) + '\n'
            )

    print('-' * 50)
    print(f'Total Predictions: {len(results)}')
    print(f'Inference Time: {elapsed:.4f} sec')
    print(f'Speed: {len(results) / elapsed:.2f} texts/sec')
    print(f'Output: {output_path}')


def main():
    # Experiment A
    run_batch_inference(
        data_path=DATA_PATH_V001,
        output_dir=(
            DATA_ROOT
            / 'scratch'
            / 'vad_v001'
            / 'experiment_a'
        )
    )


if __name__ == '__main__':
    main()
