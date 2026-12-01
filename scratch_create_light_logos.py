import os
from PIL import Image

output_dir = r"c:\Users\ANES\Desktop\yemma\frontend\public\images\logo"

# Load the transparent main logo and horizontal logo
main_img = Image.open(os.path.join(output_dir, "logo-main.png")).convert("RGBA")
horiz_img = Image.open(os.path.join(output_dir, "logo-horizontal.png")).convert("RGBA")
icon_img = Image.open(os.path.join(output_dir, "logo-icon.png")).convert("RGBA")

# Create a version optimized for dark backgrounds:
# Transform dark green pixels (r < 60, g < 100, b < 75) into bright warm ivory/gold (#F8F4EA or #E9D29A)
def create_light_version(img):
    img = img.copy()
    datas = img.getdata()
    new_data = []
    for item in datas:
        r, g, b, a = item
        if a > 20:
            # Check if this pixel is the dark green text/lines:
            if r < 50 and g < 90 and b < 70:
                # Replace with warm off-white / light ivory #F8F4EA
                new_data.append((248, 244, 234, a))
            else:
                new_data.append(item)
        else:
            new_data.append(item)
    img.putdata(new_data)
    return img

main_light = create_light_version(main_img)
main_light.save(os.path.join(output_dir, "logo-main-light.png"))

horiz_light = create_light_version(horiz_img)
horiz_light.save(os.path.join(output_dir, "logo-horizontal-light.png"))

icon_light = create_light_version(icon_img)
icon_light.save(os.path.join(output_dir, "logo-icon-light.png"))

# Also create a pure gold tinted version:
def create_gold_version(img):
    img = img.copy()
    datas = img.getdata()
    new_data = []
    for item in datas:
        r, g, b, a = item
        if a > 20:
            if r < 50 and g < 90 and b < 70:
                # Replace with gold #D4AF37
                new_data.append((212, 175, 55, a))
            else:
                new_data.append(item)
        else:
            new_data.append(item)
    img.putdata(new_data)
    return img

horiz_gold = create_gold_version(horiz_img)
horiz_gold.save(os.path.join(output_dir, "logo-horizontal-gold.png"))

print("Light and gold logo versions created successfully!")
