export const unmarkedEmotion = { id: "unmarked", name: "未標記", polarity: "unmarked" };

export function getArticleEmotion(article, emotions) {
  return emotions.find(({ id }) => id === article.emotionId) ?? unmarkedEmotion;
}

export function summarizeEmotions(articles, emotions) {
  const totals = new Map();
  const polarities = { positive: 0, neutral: 0, negative: 0, unmarked: 0 };

  for (const article of articles) {
    const emotion = getArticleEmotion(article, emotions);
    totals.set(emotion.id, (totals.get(emotion.id) ?? 0) + 1);
    polarities[emotion.polarity] += 1;
  }

  const distribution = [...emotions, unmarkedEmotion]
    .map((emotion) => ({ ...emotion, count: totals.get(emotion.id) ?? 0 }))
    .filter(({ count }) => count > 0)
    .sort((left, right) => right.count - left.count);

  return { total: articles.length, distribution, polarities };
}
