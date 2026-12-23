# Evens the tone of the whole track toward the average balance of a rock record, then limits it.
import sys, wave, numpy as np
src, dst = sys.argv[1:3]; w = wave.open(src); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), '<i2').reshape(-1, 2).astype(float) / 32768
C = np.array([45, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000.]); W = np.array([-3, -.5, 0, -1.5, -2.8, -4.8, -6.3, -8.6, -12.5, -20.])
def bands(y):
    s = np.zeros(1 << 15); n = 1 << 16; h = np.hanning(n)
    for i in range(0, len(y) - n, n // 2): s += (np.abs(np.fft.rfft(y[i:i + n] * h)) ** 2)[1:]
    f = np.fft.rfftfreq(n, 1 / sr)[1:]; return np.array([10 * np.log10(s[(f >= c / 2 ** .5) & (f < c * 2 ** .5)].sum()) for c in C])
a = x[int(4.8 * sr):int(40.8 * sr)].mean(1); b = bands(a); b -= b[2:7].mean(); t = W - W[2:7].mean(); g = np.clip(t - b, -7, 6); print('band centres ', C.astype(int).tolist()); print('before (dB)  ', (b).round(1).tolist()); print('correction   ', g.round(1).tolist())
n = 1 << int(np.ceil(np.log2(len(x) + sr))); f = np.fft.rfftfreq(n, 1 / sr); G = 10 ** (np.interp(np.log2(np.maximum(f, 20)), np.log2(C), g) / 20); y = np.stack([np.fft.irfft(np.fft.rfft(x[:, c], n) * G, n)[:len(x)] for c in (0, 1)], 1)
b2 = bands(y[int(4.8 * sr):int(40.8 * sr)].mean(1)); print('after - goal ', ((b2 - b2[2:7].mean()) - t).round(1).tolist())
# look-ahead limiter
y *= .26 / np.sqrt((y[int(4.8 * sr):int(40.8 * sr)] ** 2).mean()); p = np.abs(y).max(1); k = int(.004 * sr); pk = np.array(np.lib.stride_tricks.sliding_window_view(np.pad(p, (k, k)), 2 * k + 1).max(1)); r = np.minimum(1, .93 / np.maximum(pk, 1e-6)); rel = np.exp(-1 / (.09 * sr)); q = np.empty_like(r); e = 1.0
for i, v in enumerate(r): e = v if v < e else 1 - (1 - e) * rel; e = min(e, v) if v < e else e; q[i] = e
h = np.hanning(2 * k + 1); h /= h.sum(); q = np.convolve(np.pad(q, k, mode='edge'), h, 'valid'); y *= q[:, None]; y = np.tanh(y * 1.0) / np.tanh(1.0) * .95; print('peak', np.abs(y).max().round(3), 'level in the ska part', round(10 * np.log10((y[int(4.8 * sr):int(14.4 * sr)] ** 2).mean()), 1), 'chorus', round(10 * np.log10((y[int(26.4 * sr):int(40.8 * sr)] ** 2).mean()), 1), 'most turned down', round(20 * np.log10(q.min()), 1), 'dB')
o = wave.open(dst, 'w'); o.setnchannels(2); o.setsampwidth(2); o.setframerate(sr); o.writeframes((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes()); o.close()
