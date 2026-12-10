"""Generate original fictional slides; no private presentation assets are used."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUTPUT = Path(__file__).resolve().parents[1] / "apps/web/public/datasets/powerpoint-slides"


def main():
    for slide in range(1, 7):
        for quality in ("great", "okay", "bad"):
            image = Image.new("RGB", (1280, 720), "#f6f7f4")
            draw = ImageDraw.Draw(image)
            font = ImageFont.load_default
            draw.rectangle((0, 0, 24, 720), fill="#263951")
            draw.text(
                (72, 60),
                f"Q3 board review | Example {slide}",
                font=font(size=48),
                fill="#18202c",
            )
            y = {"great": 140, "okay": 116, "bad": 80}[quality]
            draw.text(
                (72, y),
                "Fictional data for slide-quality evaluation",
                font=font(size=28),
                fill="#65717c",
            )
            draw.text((72, 225), "Orders by quarter", font=font(size=30), fill="#18202c")
            for index in range(4):
                x = 95 + index * 205
                height = 90 + ((index + slide) % 4) * 55
                draw.rectangle((x, 600 - height, x + 120, 600), fill="#2a737b")
                draw.text((x, 620), f"Q{index + 1}", font=font(size=24), fill="#18202c")
            draw.text(
                (920, 300),
                f"Example metric\n{slide * 12}% growth",
                font=font(size=28),
                fill="#18202c",
            )
            draw.text(
                (72, 685),
                "Original synthetic fixture. Not a real business report.",
                font=font(size=16),
                fill="#65717c",
            )
            folder = OUTPUT / "q3-board-review" / f"slide-{slide:02}"
            folder.mkdir(parents=True, exist_ok=True)
            image.save(folder / f"{quality}.png")


if __name__ == "__main__":
    main()
