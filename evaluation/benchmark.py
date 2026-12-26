import time

import torch

from inference.model import VADModel


def main():
    model = VADModel()

    texts = [
        '我終於考上了！真的太開心了！',
        '今天坐在窗邊喝茶，感覺很放鬆。',
        '我真的受夠了，氣死我了！',
        '最近什麼事情都提不起勁。',
        '今天下午三點去超市。',
    ] * 200

    batch_sizes = [1, 8, 16, 32, 64, 128]

    print(f'Device: {model.device}')
    print(f'Total texts: {len(texts)}')

    if model.device.type != 'cuda':
        raise RuntimeError('CUDA is unavailable')

    for batch_size in batch_sizes:
        # Warm-up
        model.predict_batch(texts[:batch_size], batch_size=batch_size)

        torch.cuda.synchronize()
        torch.cuda.reset_peak_memory_stats()

        start = time.perf_counter()

        model.predict_batch(texts, batch_size=batch_size)

        torch.cuda.synchronize()

        elapsed = time.perf_counter() - start

        speed = len(texts) / elapsed
        memory = torch.cuda.max_memory_allocated() / 1024**2

        print(f'Batch Size: {batch_size}')
        print(f'Time: {elapsed:.4f} sec')
        print(f'Speed: {speed:.2f} texts/sec')
        print(f'Peak VRAM: {memory:.2f} MB')
        print('-' * 40)


if __name__ == '__main__':
    main()
