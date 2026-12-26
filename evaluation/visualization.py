import matplotlib.pyplot as plt
import pandas as pd
import seaborn as sns

from evaluation.statistics import EXPERIMENT_DIR, VAD_COLUMNS


OUTPUT_DIR = EXPERIMENT_DIR / 'figures'

sns.set_theme(style='whitegrid')

plt.rcParams['font.sans-serif'] = [
    'Microsoft JhengHei',
    'Noto Sans CJK TC',
    'DejaVu Sans'
]

plt.rcParams['axes.unicode_minus'] = False


def plot_histogram(df):
    fig, axes = plt.subplots(1, 3, figsize=(16, 5))

    colors = ['steelblue', 'orange', 'seagreen']

    for ax, column, color in zip(
        axes, VAD_COLUMNS, colors, strict=True
    ):
        sns.histplot(
            data=df,
            x=column,
            bins=50,
            kde=True,
            color=color,
            ax=ax
        )

        ax.axvline(
            df[column].mean(),
            color='red',
            linestyle='--',
            label='Mean'
        )

        ax.axvline(
            3,
            color='black',
            linestyle=':',
            label='Reference = 3'
        )

        ax.set_title(column.capitalize())
        ax.set_xlim(1, 5)
        ax.legend()

    fig.tight_layout()
    fig.savefig(OUTPUT_DIR / 'histogram.png', dpi=300)
    plt.close(fig)


def plot_scatter(df):
    fig, ax = plt.subplots(figsize=(12, 9))

    sns.scatterplot(
        data=df,
        x='valence',
        y='arousal',
        hue='label',
        palette='tab10',
        alpha=0.45,
        s=25,
        ax=ax
    )

    ax.axvline(3, color='black', linestyle='--')
    ax.axhline(3, color='black', linestyle='--')

    ax.set_xlim(1, 5)
    ax.set_ylim(1, 5)
    ax.set_aspect('equal')

    ax.set_title('Experiment A - VA Distribution')
    ax.set_xlabel('Valence')
    ax.set_ylabel('Arousal')

    ax.legend(bbox_to_anchor=(1.02, 1), loc='upper left')

    fig.tight_layout()
    fig.savefig(OUTPUT_DIR / 'scatter.png', dpi=300)
    plt.close(fig)


def plot_centroids(df):
    centroids = df.groupby('label')[VAD_COLUMNS].mean()

    fig, ax = plt.subplots(figsize=(12, 8))

    for label, row in centroids.iterrows():
        v = row['valence']
        a = row['arousal']

        ax.scatter(v, a, s=150)

        ax.annotate(
            label,
            (v, a),
            xytext=(8, 8),
            textcoords='offset points',
            fontsize=11
        )

    ax.axvline(3, color='gray', linestyle='--')
    ax.axhline(3, color='gray', linestyle='--')

    ax.set_xlim(2.2, 4.2)
    ax.set_ylim(2.9, 4.0)

    ax.set_title('Experiment A - Emotion Centroids')
    ax.set_xlabel('Valence')
    ax.set_ylabel('Arousal')

    fig.tight_layout()
    fig.savefig(OUTPUT_DIR / 'centroids.png', dpi=300)
    plt.close(fig)


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    df = pd.read_json(
        EXPERIMENT_DIR / 'predictions.jsonl',
        lines=True,
        encoding='utf-8'
    )

    plot_histogram(df)
    plot_scatter(df)
    plot_centroids(df)

    print(f'Figures saved to: {OUTPUT_DIR}')


if __name__ == '__main__':
    main()
