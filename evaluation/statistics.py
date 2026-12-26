import pandas as pd

from preprocessing.dataset import DATA_PATH


EXPERIMENT_DIR = (
    DATA_PATH.parents[2]
    / 'scratch'
    / 'vad_v001'
    / 'experiment_a'
)

VAD_COLUMNS = ['valence', 'arousal', 'dominance']


def main():
    input_path = EXPERIMENT_DIR / 'predictions.jsonl'

    df = pd.read_json(
        input_path,
        lines=True,
        encoding='utf-8',
        dtype={'source_item_id': str}
    )

    pd.set_option('display.max_columns', None)
    pd.set_option('display.width', 150)
    pd.set_option('display.precision', 4)

    # 資料完整性檢查
    print('=== Dataset Information ===')
    print(f'Total Records: {len(df)}')

    print('\n=== Missing Values ===')
    print(df.isna().sum())

    print('\n=== Duplicate Records ===')
    print(df.duplicated(
        subset=['source_id', 'source_item_id']
    ).sum())

    # 整體描述性統計
    overall = df[VAD_COLUMNS].describe(
        percentiles=[0.05, 0.25, 0.5, 0.75, 0.95]
    )

    print('\n=== Overall Statistics ===')
    print(overall)

    # 各情緒平均值
    means = df.groupby('label')[VAD_COLUMNS].mean()

    print('\n=== Mean by Label ===')
    print(means.sort_values('valence'))

    # 各情緒標準差
    stds = df.groupby('label')[VAD_COLUMNS].std()

    print('\n=== Standard Deviation by Label ===')
    print(stds)

    # 各情緒中位數
    medians = df.groupby('label')[VAD_COLUMNS].median()

    print('\n=== Median by Label ===')
    print(medians)

    # 相關係數矩陣
    correlation = df[VAD_COLUMNS].corr()

    print('\n=== Correlation Matrix ===')
    print(correlation)

    # 儲存統計結果
    overall.to_csv(
        EXPERIMENT_DIR / 'overall_statistics.csv',
        encoding='utf-8-sig'
    )

    means.to_csv(
        EXPERIMENT_DIR / 'label_means.csv',
        encoding='utf-8-sig'
    )

    stds.to_csv(
        EXPERIMENT_DIR / 'label_stds.csv',
        encoding='utf-8-sig'
    )

    medians.to_csv(
        EXPERIMENT_DIR / 'label_medians.csv',
        encoding='utf-8-sig'
    )

    correlation.to_csv(
        EXPERIMENT_DIR / 'correlation.csv',
        encoding='utf-8-sig'
    )

    df['valence_extremity'] = (
        df['valence'] - 3
    ).abs()

    print('\n=== Nonlinear Relationship ===')

    print(
        df[['valence_extremity', 'arousal']].corr()
    )


if __name__ == '__main__':
    main()
