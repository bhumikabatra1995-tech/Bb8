#!/bin/sh
# Builds dist-preview/index.html: the whole app in one page, with sample captions.
set -e
npx tsc -b && npx vite build --mode preview
sed -i 's|</title>|</title><meta name="claude:search" content="A clickable mock-up of a party caption game for an engagement. Guests add a name, choose the number shown on the big screen and send a caption. Hosts read the captions without names, tap one to reveal who wrote it, and keep score. Navy night sky, fairy lights and a skyline.">|' dist-preview/index.html
