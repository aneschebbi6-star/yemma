import os
from PIL import Image

output_dir = r"c:\Users\ANES\Desktop\yemma\frontend\public\images\logo"
os.makedirs(output_dir, exist_ok=True)

primary_path = os.path.join(output_dir, "logo-primary.jpg")
sheet_path = os.path.join(output_dir, "logo-brand-sheet.jpg")

im_primary = Image.open(primary_path)
print("Primary size:", im_primary.size)

im_sheet = Image.open(sheet_path)
print("Sheet size:", im_sheet.size)

# The background color in both images is a soft warm off-white / ivory.
# Let's inspect the corner pixel color:
bg_color = im_primary.getpixel((10, 10))
print("Background corner color:", bg_color)

# Function to make background transparent for light backgrounds:
def make_transparent(img, tolerance=25):
    img = img.convert("RGBA")
    datas = img.getdata()
    new_data = []
    # Sample background from (0,0)
    bg_r, bg_g, bg_b = img.getpixel((0, 0))[:3]
    
    for item in datas:
        r, g, b, a = item
        # Calculate distance to background color
        diff = abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b)
        if diff < tolerance:
            new_data.append((r, g, b, 0))
        elif diff < tolerance * 2:
            # Smooth edge alpha
            alpha = int(255 * (diff - tolerance) / tolerance)
            new_data.append((r, g, b, min(a, alpha)))
        else:
            new_data.append(item)
    img.putdata(new_data)
    return img

# 1. Main logo cropped from logo-primary.jpg
# Find bounding box of non-background content
w, h = im_primary.size
# Crop center logo (trim margins)
crop_main = im_primary.crop((int(w * 0.05), int(h * 0.15), int(w * 0.95), int(h * 0.85)))
crop_main.save(os.path.join(output_dir, "logo-main.jpg"), quality=95)

main_trans = make_transparent(crop_main, tolerance=28)
main_trans.save(os.path.join(output_dir, "logo-main.png"))
print("Saved logo-main.png")

# 2. Extract emblem icon only from logo-primary.jpg (the arch and zellige star)
# It's in the upper half of the logo
crop_icon = im_primary.crop((int(w * 0.30), int(h * 0.16), int(w * 0.70), int(h * 0.49)))
crop_icon.save(os.path.join(output_dir, "logo-icon-raw.jpg"), quality=95)
icon_trans = make_transparent(crop_icon, tolerance=28)
icon_trans.save(os.path.join(output_dir, "logo-icon.png"))
print("Saved logo-icon.png")

# 3. Create favicon
favicon_img = icon_trans.resize((64, 64), Image.Resampling.LANCZOS)
favicon_img.save(r"c:\Users\ANES\Desktop\yemma\frontend\public\favicon.ico", format="ICO")
favicon_img.save(os.path.join(output_dir, "favicon-64.png"))
print("Saved favicon.ico")

# 4. Extract horizontal logo from sheet (bottom middle-right)
sw, sh = im_sheet.size
# Bottom variations in sheet:
# left: icon alone (around y = 0.65 to 0.90, x = 0.03 to 0.23)
# middle: horizontal lockup (around y = 0.67 to 0.88, x = 0.28 to 0.65)
# right: black logo
crop_horizontal = im_sheet.crop((int(sw * 0.28), int(sh * 0.67), int(sw * 0.65), int(sh * 0.88)))
crop_horizontal.save(os.path.join(output_dir, "logo-horizontal.jpg"), quality=95)
horiz_trans = make_transparent(crop_horizontal, tolerance=28)
horiz_trans.save(os.path.join(output_dir, "logo-horizontal.png"))
print("Saved logo-horizontal.png")

print("Processing complete!")
