import os

name = os.listdir("/input")[0]
with open("/input/" + name, "rb") as f:
    data = f.read().strip()

letters = data.translate(None, b"0123456789")
counts = data.translate(
    bytes.maketrans(b"abcdefghijklmnopqrstuvwxyz", b" " * 26)
).split()
table = list(map(bytes, zip(range(256))))
decoded = b"".join(map(bytes.__mul__, map(table.__getitem__, letters), map(int, counts)))

os.makedirs("/output", exist_ok=True)
with open("/output/" + name[:-3] + ".out", "wb") as f:
    f.write(decoded + b"\n")
