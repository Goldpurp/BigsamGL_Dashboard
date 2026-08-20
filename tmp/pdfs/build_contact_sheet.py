from pathlib import Path

from PIL import Image, ImageDraw


source = Path("tmp/pdfs/rendered")
pages = sorted(source.glob("page-*.png"))
thumb_width = 260
margin = 18
label_height = 24
columns = 3

thumbs = []
for index, page in enumerate(pages, start=1):
    image = Image.open(page).convert("RGB")
    height = round(image.height * thumb_width / image.width)
    image.thumbnail((thumb_width, height), Image.Resampling.LANCZOS)
    thumbs.append((index, image.copy()))

rows = (len(thumbs) + columns - 1) // columns
cell_height = max(image.height for _, image in thumbs) + label_height
sheet = Image.new(
    "RGB",
    (
        margin + columns * (thumb_width + margin),
        margin + rows * (cell_height + margin),
    ),
    "#dfe6e2",
)
draw = ImageDraw.Draw(sheet)

for position, (page_number, image) in enumerate(thumbs):
    row, column = divmod(position, columns)
    x = margin + column * (thumb_width + margin)
    y = margin + row * (cell_height + margin)
    sheet.paste(image, (x, y))
    draw.text((x, y + image.height + 4), f"Page {page_number}", fill="#10233f")

output = Path("tmp/pdfs/contact-sheet.png")
sheet.save(output, quality=95)
print(output.resolve())
