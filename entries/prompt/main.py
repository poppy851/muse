import os

os.makedirs("/output", exist_ok=True)
with open("/output/entry.txt", "w", encoding="utf-8") as f:
    f.write(
        "Photograph [subject] in natural light. A faint crescent-shaped lens smudge "
        "softens only the upper-right corner.\n"
        "A crescent-shaped lens smudge"
    )
