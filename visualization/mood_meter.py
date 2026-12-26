from itertools import pairwise

import matplotlib.pyplot as plt
from matplotlib.patches import Circle, Rectangle

from inference.mood_meter import AROUSAL_THRESHOLDS, MOOD_MATRIX, NEUTRAL_RADIUS, VALENCE_THRESHOLDS


COLORS = (
    ('#EF5350', '#EF9A9A', '#FFF176', '#FFCA28'),
    ('#E57373', '#FFCDD2', '#FFF9C4', '#FFE082'),
    ('#64B5F6', '#BBDEFB', '#C8E6C9', '#81C784'),
    ('#42A5F5', '#90CAF9', '#A5D6A7', '#66BB6A')
)


def plot_mood_meter(result: dict):
    plt.rcParams['font.sans-serif'] = ['Microsoft JhengHei']
    plt.rcParams['axes.unicode_minus'] = False

    _, ax = plt.subplots(figsize=(10, 10))

    x_edges = (-2, *VALENCE_THRESHOLDS, 2)
    y_edges = (-2, *AROUSAL_THRESHOLDS, 2)

    # 繪製 4×4 情緒區域
    for row in range(4):
        for col in range(4):
            x = x_edges[col]
            y = y_edges[3 - row]

            width = x_edges[col + 1] - x
            height = y_edges[4 - row] - y

            rect = Rectangle(
                (x, y),
                width,
                height,
                facecolor=COLORS[row][col],
                edgecolor='white',
                linewidth=2,
                alpha=0.8
            )

            ax.add_patch(rect)

            # 情緒名稱
            ax.text(
                x + width / 2,
                y + height / 2,
                MOOD_MATRIX[row][col],
                ha='center',
                va='center',
                fontsize=14,
                alpha=0.65
            )

    # 中性區域
    neutral = Circle(
        (0, 0),
        NEUTRAL_RADIUS,
        facecolor='white',
        edgecolor='gray',
        linestyle='--',
        alpha=0.9,
        zorder=3
    )

    ax.add_patch(neutral)
    ax.text(0, 0, '中性', ha='center', va='center', zorder=4)

    # 段落情緒軌跡
    trajectory = result['trajectory']

    # 繪製方向箭頭
    for start, end in pairwise(trajectory):
        ax.annotate(
            '',
            xy=(end['valence'], end['arousal']),
            xytext=(start['valence'], start['arousal']),
            arrowprops={
                'arrowstyle': '-|>',
                'color': '#263238',
                'lw': 2,
                'mutation_scale': 18,
                'shrinkA': 13,
                'shrinkB': 13
            },
            zorder=5
        )

    # 繪製帶有編號的圓點
    for i, point in enumerate(trajectory):
        x = point['valence']
        y = point['arousal']

        ax.scatter(
            x,
            y,
            s=350,
            color='#263238',
            edgecolors='white',
            linewidths=1.5,
            label='段落情緒軌跡' if i == 0 else None,
            zorder=6
        )

        ax.text(
            x,
            y,
            str(point['paragraph_id']),
            color='white',
            fontsize=10,
            fontweight='bold',
            ha='center',
            va='center',
            zorder=7
        )

    # 全文情緒座標
    article = result['aggregation']['article']
    calibrated = article['calibrated']

    ax.scatter(
        calibrated['valence'],
        calibrated['arousal'],
        marker='*',
        s=500,
        color='#7B1FA2',
        edgecolors='white',
        linewidths=1.5,
        label=f"全文情緒：{article['mood']['emotion']}",
        zorder=8
    )

    # 座標軸設定
    ax.set_xlim(-2, 2)
    ax.set_ylim(-2, 2)

    ax.set_xticks(x_edges)
    ax.set_yticks(y_edges)

    ax.set_xlabel('Valence（愉悅程度）', fontsize=13)
    ax.set_ylabel('Arousal（喚醒程度）', fontsize=13)

    ax.set_title('Diary Mood Meter', fontsize=18)
    ax.set_aspect('equal')

    ax.legend(
        loc='upper center',
        bbox_to_anchor=(0.5, -0.10),
        ncol=2,
        frameon=False
    )

    plt.tight_layout()
    plt.show()
