import os

os.makedirs("/output", exist_ok=True)
with open("/output/entry.txt", "w", encoding="utf-8") as f:
    f.write(
        "Candid photo of the subject in soft side light, worn textures, "
        "chipped enamel mug at left, muted film tones, 35mm grain\n"
        "a chipped enamel mug"
    )
