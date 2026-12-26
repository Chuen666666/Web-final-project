from collections import defaultdict

import numpy as np


def hierarchical_pooling(chunks):
    if not chunks:
        raise ValueError('No chunks provided')

    # 按照 Paragraph ID 分組
    groups = defaultdict(list)

    for chunk in chunks:
        groups[chunk['paragraph_id']].append(chunk)

    paragraph_results = []

    # 第一層：Chunk → Paragraph
    for paragraph_id, group in sorted(groups.items()):
        scores = np.array([[chunk['valence'], chunk['arousal'], chunk['dominance']] for chunk in group])

        weights = np.array([chunk['content_token_count'] for chunk in group])

        if weights.sum() <= 0:
            raise ValueError('Paragraph has no valid tokens')

        vad = np.average(scores, axis=0, weights=weights)

        paragraph_results.append(
            {
                'paragraph_id': paragraph_id,
                'chunk_count': len(group),
                'content_token_count': int(weights.sum()),
                'valence': float(vad[0]),
                'arousal': float(vad[1]),
                'dominance': float(vad[2]),
            }
        )

    # 第二層：Paragraph → Article
    paragraph_scores = np.array([[p['valence'], p['arousal'], p['dominance']] for p in paragraph_results])

    article_vad = np.mean(paragraph_scores, axis=0)

    return {
        'method': 'hierarchical_pooling',
        'article': {
            'valence': float(article_vad[0]),
            'arousal': float(article_vad[1]),
            'dominance': float(article_vad[2]),
        },
        'paragraphs': paragraph_results,
    }
