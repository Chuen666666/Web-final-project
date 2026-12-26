from collections import Counter

from preprocessing.dataset import DATA_PATH, load_dataset


def main():
    records = load_dataset()

    print(f'Dataset Path: {DATA_PATH}')
    print(f'Total Records: {len(records)}')

    print('-' * 50)

    print('Fields:')
    print(list(records[0].keys()))

    print('-' * 50)

    labels = Counter(record['label'] for record in records)

    for label, count in labels.most_common():
        print(f'{label}: {count}')

    print('-' * 50)

    lengths = [len(record['text']) for record in records]

    print(f'Min Length: {min(lengths)}')
    print(f'Max Length: {max(lengths)}')
    print(f'Average Length: {sum(lengths) / len(lengths):.2f}')

    print(f'Unique Texts: {len({r["text"] for r in records})}')


if __name__ == '__main__':
    main()
