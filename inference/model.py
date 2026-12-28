import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer


class VADModel:
    def __init__(self, model_name='Pectics/vad-macbert', max_length=256, *, revision=None):
        self.device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')

        self.max_length = max_length

        self.tokenizer = AutoTokenizer.from_pretrained(model_name, revision=revision)

        self.model = AutoModelForSequenceClassification.from_pretrained(model_name, revision=revision).to(self.device)

        self.model.eval()

    def predict(self, text):
        return self.predict_batch([text])[0]

    @torch.inference_mode()
    def predict_batch(self, texts, batch_size=16):
        results = []

        if batch_size < 1:
            raise ValueError('batch_size must be greater than 0')

        for i in range(0, len(texts), batch_size):
            batch = texts[i : i + batch_size]

            inputs = self.tokenizer(
                batch, return_tensors='pt', padding=True, truncation=True, max_length=self.max_length
            ).to(self.device)

            outputs = self.model(**inputs)

            for v, a, d in outputs.logits.cpu().tolist():
                results.append({'valence': v, 'arousal': a, 'dominance': d})

        return results
