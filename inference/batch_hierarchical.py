import json
import time

from inference.analyzer import DiaryAnalyzer
from inference.model import VADModel
from preprocessing.dataset import DATA_PATH, load_dataset


OUTPUT_DIR = (
    DATA_PATH.parents[2]
    / 'scratch'
    / 'vad_v001'
    / 'experiment_b'
)


def main():
    records = load_dataset()

    model = VADModel()
    analyzer = DiaryAnalyzer(model)

    print(f'Device: {model.device}')
    print(f'Total Records: {len(records)}')

    results = []
    multi_sentence_count = 0

    start = time.perf_counter()

    for i, record in enumerate(records, start=1):

        article_id = (
            f"{record['source_id']}:"
            f"{record['source_item_id']}"
        )

        analysis = analyzer.analyze(
            record['text'],
            article_id=article_id,
            batch_size=64
        )

        article = analysis['aggregation']['article']

        sentence_count = analysis.get(
            'sentence_count',
            analysis.get('paragraph_count')
        )

        if sentence_count is None:
            raise KeyError('Missing sentence count')

        if sentence_count > 1:
            multi_sentence_count += 1

        results.append({
            'source_id': record['source_id'],
            'source_item_id': record['source_item_id'],
            'label': record['label'],
            'sentence_count': sentence_count,
            'chunk_count': analysis['chunk_count'],
            'valence': article['valence'],
            'arousal': article['arousal'],
            'dominance': article['dominance']
        })

        if i % 500 == 0:
            print(f'Progress: {i}/{len(records)}')

    elapsed = time.perf_counter() - start

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    output_path = OUTPUT_DIR / 'predictions.jsonl'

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
    print(f'Multi-sentence Records: {multi_sentence_count}')
    print(f'Inference Time: {elapsed:.4f} sec')
    print(f'Speed: {len(results) / elapsed:.2f} texts/sec')
    print(f'Output: {output_path}')


if __name__ == '__main__':
    main()
