import os

name = os.listdir("/input")[0]
with open("/input/" + name, "rb") as f:
    data = f.read()

letters = data.translate(None, b"0123456789\n")
counts = map(
    int,
    data.translate(bytes.maketrans(b"abcdefghijklmnopqrstuvwxyz", b" " * 26)).split(),
)
table = list(map(bytes, zip(range(256))))
decoded = b"".join([table[i] * c for i, c in zip(letters, counts)])

with open("/output/" + name[:-3] + ".out", "wb") as f:
    f.write(decoded + b"\n")
