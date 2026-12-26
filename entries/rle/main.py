import os
import sys

# Use the contest file layout when an input file is mounted.
try:
    name = next((n for n in os.listdir("/input") if n.endswith(".in")), None)
except FileNotFoundError:
    name = None

if name:
    with open("/input/" + name, "rb") as f:
        data = f.read()
else:
    data = sys.stdin.buffer.readline()

letters = data.translate(None, b"0123456789\r\n")
counts = map(
    int,
    data.translate(bytes.maketrans(b"abcdefghijklmnopqrstuvwxyz", b" " * 26)).split(),
)
# Pad to ASCII 'a' so each byte indexes its one-byte literal directly.
table = (b"",) * 97 + (
    b"a", b"b", b"c", b"d", b"e", b"f", b"g", b"h", b"i", b"j", b"k", b"l", b"m",
    b"n", b"o", b"p", b"q", b"r", b"s", b"t", b"u", b"v", b"w", b"x", b"y", b"z",
)
decoded = b"".join([table[i] * c for i, c in zip(letters, counts)])

if name:
    os.makedirs("/output", exist_ok=True)
    with open("/output/" + name[:-3] + ".out", "wb") as f:
        f.write(decoded + b"\n")
else:
    sys.stdout.buffer.write(decoded + b"\n")
