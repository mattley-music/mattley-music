#!/bin/bash
# Turns an original clip into a tiny lo-fi background loop.
# Usage: ./encode-background.sh /path/to/clip.MOV name     writes name.webm, name.mp4 and name-poster.jpg
# The clips in use: NO1.MOV as "background" (its poster is called poster.jpg), NO2.MOV as "crowd", NO3.MOV as "phone"
set -e
name=${2:?give the result a name}
cd "$(dirname "$0")/src/media"
tmp=$(mktemp -d)
trap 'rm -r "$tmp"' EXIT
length=$(ffprobe -v error -select_streams v:0 -show_entries stream=duration -of csv=p=0 "$1" | head -1 | tr -d ,)
# 256x144 at 12 fps, darker blacks, and the first 0.75 s blended over the end so the loop has no visible cut
ffmpeg -v error -y -i "$1" -an -filter_complex "[0:v:0]fps=12,scale=256:144:flags=area:in_range=pc:out_range=tv,format=gray,curves=all='0/0 0.2/0.03 0.45/0.2 0.7/0.5 1/0.95',format=yuv420p,split=2[a][b];[a]trim=start=0.75,setpts=PTS-STARTPTS[m];[b]trim=end=0.75,setpts=PTS-STARTPTS[h];[m][h]xfade=transition=fade:duration=0.75:offset=$(echo "$length - 1.55" | bc)[v]" -map "[v]" -c:v ffv1 "$tmp/loop.mkv"
ffmpeg -v error -y -i "$tmp/loop.mkv" -c:v libsvtav1 -preset 2 -crf 52 -pix_fmt yuv420p -g 600 "$name.webm" 2>/dev/null &
ffmpeg -v error -y -i "$tmp/loop.mkv" -c:v libx264 -preset veryslow -tune film -crf 33 -pix_fmt yuv420p -g 600 -movflags +faststart "$name.mp4"
wait
ffmpeg -v error -y -i "$name.mp4" -frames:v 1 -q:v 6 "$name-poster.jpg"
ls -l "$name"*
