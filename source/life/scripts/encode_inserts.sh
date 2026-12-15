#!/bin/zsh
# Encode the insert PNG sequences (rendered at 1280x720) to 1920x1080 H.264.
# Upscale (lanczos), gentle grade, soft vignette, fine temporal luma grain; no audio.
# usage: encode_inserts.sh kettle|handpump [crf]
set -e
cd "$(dirname "$0")/../inserts"
NAME=$1
CRF=${2:-21}
ffmpeg -y -loglevel error -framerate 24 -start_number 1 -i ${NAME}_frames/%04d.png \
  -vf "scale=1920:1080:flags=lanczos,eq=contrast=1.02:saturation=1.02:gamma=1.0,vignette=angle=PI/7,noise=c0s=4:c0f=t" \
  -c:v libx264 -preset slow -crf $CRF -pix_fmt yuv420p -profile:v high -r 24 -an -movflags +faststart ${NAME}.mp4
ls -l ${NAME}.mp4
