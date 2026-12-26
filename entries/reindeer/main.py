import os

os.makedirs("/output", exist_ok=True)
with open("/output/entry.txt", "w", encoding="utf-8") as f:
    f.write("Meet Ctrl+Z, Santa's backup reindeer: he only flies when Christmas night needs undoing.")
