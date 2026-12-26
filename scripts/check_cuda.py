import torch


print('PyTorch:', torch.__version__)
print('CUDA Available:', torch.cuda.is_available())
print('CUDA Version:', torch.version.cuda)

if torch.cuda.is_available():
    print('GPU:', torch.cuda.get_device_name(0))

    x = torch.rand(1000, 1000, device='cuda')
    print('Tensor Device:', x.device)
