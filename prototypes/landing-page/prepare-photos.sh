#!/bin/bash
# Makes the pictures for the camera's display: cut to its 4:3 shape, 960 x 720, colour photos turned black and white.
# Saved without grain, which would make the files three times as big. src/viewer.js adds the same grain to all of them.
# Usage: ./prepare-photos.sh /path/to/folder     needs ImageMagick. The originals are only read.
set -e
out="$(cd "$(dirname "$0")" && pwd)/src/media"
cd "${1:?give the folder with the photos}"
# file | name on the site | height of the crop's middle, 0 top to 1 bottom | how much of the photo's own grain to remove | for colour photos: share of red, green and blue, then black point, white point and gamma
while IFS='|' read -r file name middle calm mix levels; do
    [ -n "$file" ] || continue
    (
        tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
        treat=()
        # The soft S-curve brings them to the look of the photos that were black and white already
        [ -n "$mix" ] && treat=(-color-matrix "$mix $mix $mix" -colorspace Gray -level "$levels" -sigmoidal-contrast 3x45%)
        size=$(magick "$file[0]" -auto-orient -resize '1200x>' -format '%w %h' info:)
        read -r w h <<< "$size"
        cut=$((w * 3 / 4))
        top=$(echo "t = $h * $middle - $cut / 2; if (t < 0) t = 0; if (t > $h - $cut) t = $h - $cut; scale = 0; t / 1" | bc)
        magick "$file[0]" -auto-orient -resize '1200x>' -crop "${w}x$cut+0+$top" +repage "${treat[@]}" -colorspace Gray -resize '960x720!' -wavelet-denoise "$calm" "$tmp/photo.png"
        magick "$tmp/photo.png" -colorspace Gray -strip -define webp:method=6 -quality ${QUALITY:-58} "$out/$name.webp"
    ) &
done <<'LIST'
IMG_0017 copy.JPG|laughing|.50|1%
MR-00205.jpg|backlight|.43|1%|.30 .45 .25|5%,108%,0.72
com.apple.Foundation.NSItemProvider.CLylWa.JPEG|pointing|.5|1%
united-2025-bildwerk89-00230.jpg|smoke|.45|2.2%|.62 .28 .10|5%,90%,0.80
IMG_0191.JPG|from-behind|.36|1%
com.apple.Foundation.NSItemProvider.tJZETD.JPEG|looking-up|.42|1%
runclub-ulm-mattley-liederkranz-2026-bildwerk89-1800.jpg|open-air|.62|1%|.25 .55 .20|2%,90%,0.78
com.apple.Foundation.NSItemProvider.s5GQxG.JPEG|crowd-lights|.60|1%
matze-pressefoto-dj-2026-bildwerk89-183.jpg|portrait|.30|1%|.35 .50 .15|1%,97%,0.85
com.apple.Foundation.NSItemProvider.bcWEmK.JPEG|close-up|.30|1%
united-2025-bildwerk89-00393.jpg|stage|.60|2%
LIST
wait
