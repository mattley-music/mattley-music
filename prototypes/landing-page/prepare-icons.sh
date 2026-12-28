#!/bin/bash
# Makes the icons for browser tabs and home screens from the cover of the Spotify playlist: the chrome platter, lying like a rising sun.
# Usage: ./prepare-icons.sh     needs ImageMagick
set -e
cd "$(dirname "$0")"
cover="../spotify-cover/mattley-spotify-cover-silver-slant.jpg"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
magick "$cover" -fuzz 4% -trim +repage "$tmp/platter.png"

# size | width of the platter in % | brightness | blur in pixels, which merges stripes too fine for the smallest size | rounded corners in %
icon() {
    local k=$(($1 * 8)) shape="rectangle 0,0 $(($1 * 8)),$(($1 * 8))"
    [ "$5" = 0 ] || shape="roundrectangle 0,0 $((k - 1)),$((k - 1)) $((k * $5 / 100)),$((k * $5 / 100))"
    magick -size "${k}x$k" xc:black \( "$tmp/platter.png" -resize "$((k * $2 / 100))x" -gamma "$3" -blur "0x$(echo "$4 * 8" | bc)" \) -gravity center -composite \
        \( -size "${k}x$k" xc:black -fill white -draw "$shape" \) -alpha off -compose CopyOpacity -composite \
        -filter Box -resize "$1x$1" -strip -depth 8 "$6"
}
icon 16 94 1.4 .35 22 "$tmp/16.png"
icon 32 94 1.3 .05 22 "$tmp/32.png"
icon 48 92 1.25 .05 22 "$tmp/48.png"
icon 96 90 1.15 .05 22 src/static/icon.png
# iPhones round the corners themselves
icon 180 80 1.05 .05 0 "$tmp/180.png"
magick "$tmp/180.png" -background black -alpha remove -alpha off -depth 8 src/static/apple-touch-icon.png
magick "$tmp/16.png" "$tmp/32.png" "$tmp/48.png" src/static/favicon.ico
